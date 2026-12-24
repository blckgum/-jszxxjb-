"""Wake authenticated tabs after commit. Clients fetch details through the usual ACLs."""

import asyncio
import threading
from contextlib import closing, contextmanager

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from starlette.concurrency import run_in_threadpool

from accounts import digest
from db import connect, now, write

router = APIRouter(prefix="/api")


class Hub:
    def __init__(self):
        self.channels = {}
        self.lock = threading.Lock()

    @contextmanager
    def listen(self, uid):
        event = asyncio.Event()
        channel = (asyncio.get_running_loop(), event)
        with self.lock:
            self.channels.setdefault(uid, set()).add(channel)
        try:
            yield event
        finally:
            with self.lock:
                self.channels[uid].discard(channel)
                if not self.channels[uid]:
                    del self.channels[uid]

    def refresh(self, ids):
        with self.lock:
            for uid in ids:
                for loop, event in self.channels.get(uid, ()):
                    loop.call_soon_threadsafe(event.set)


def owner(root, token):
    with closing(connect(root)) as db:
        row = db.execute(
            """SELECT u.id FROM sessions s JOIN users u ON s.uid=u.id
            WHERE s.digest=? AND s.expires>? AND u.active=1 AND u.must_change=0""",
            (token, now()),
        ).fetchone()
    return row[0] if row else None


@router.websocket("/live")
async def live(ws: WebSocket):
    state = ws.app.state
    secure = state.secure or ws.url.scheme == "wss"
    origin = ("https://" if secure else "http://") + ws.headers.get("host", "")
    if ws.headers.get("origin") != origin:
        await ws.close(code=1008)
        return
    token = digest(ws.cookies.get("hly", ""))
    uid = await run_in_threadpool(owner, state.root, token)
    if not uid:
        await ws.close(code=1008)
        return
    with state.live.listen(uid) as changed:
        await ws.accept()
        read = asyncio.create_task(ws.receive())
        try:
            await ws.send_json({"type": "ready"})
            while True:
                wait = asyncio.create_task(changed.wait())
                try:
                    await asyncio.wait(
                        [wait, read], timeout=25, return_when=asyncio.FIRST_COMPLETED
                    )
                finally:
                    wait.cancel()
                if read.done():
                    if read.result()["type"] != "websocket.disconnect":
                        await ws.close(code=1008)
                    return
                refresh = changed.is_set()
                changed.clear()
                if await run_in_threadpool(owner, state.root, token) != uid:
                    await ws.close(code=4401)
                    return
                await ws.send_json({"type": "refresh" if refresh else "heartbeat"})
        except (WebSocketDisconnect, OSError):
            pass
        finally:
            read.cancel()
            await asyncio.gather(read, return_exceptions=True)


class Changes:
    def __init__(self):
        self.inbox = set()
        self.views = set()


@contextmanager
def changing(db, request):
    """Only inbox deliveries get device notifications. Read receipts just update dashboards."""
    with deliver(db, request.app.state) as events:
        yield events


@contextmanager
def deliver(db, state):
    events = Changes()
    with write(db):
        yield events
        if events.inbox and state.ntfy:
            state.ntfy.enqueue(db, events.inbox)
    state.live.refresh(events.views | events.inbox)
