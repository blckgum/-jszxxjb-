"""Optional self-hosted ntfy notifications. No student content leaves the app."""

import asyncio
import json
import logging
import re
import sqlite3
from contextlib import closing
from pathlib import Path

import httpx
from fastapi import APIRouter, Request

from accounts import DB, Input, User
from db import check, connect, now, write
from storage import configured, service_url

router = APIRouter(prefix="/api")
REMINDER = "红柳云有新消息，请登录查看。"


class OptIn(Input):
    enabled: bool


class Ntfy:
    def __init__(self, url, token, topics):
        endpoint = service_url(url)
        if endpoint.hostname.rstrip(".").lower() == "ntfy.sh":
            raise ValueError("请配置校内私有 ntfy 服务")
        self.url = endpoint.geturl().rstrip("/")
        self.token = token
        if not isinstance(topics, dict) or not topics:
            raise ValueError("推送映射文件需要包含账号和专属主题")
        self.topics = {name.lower(): topic for name, topic in topics.items()}
        if (
            any(
                not isinstance(t, str)
                or not re.fullmatch(r"hly-[a-zA-Z0-9_-]{12,60}", t)
                for t in self.topics.values()
            )
            or len(set(self.topics.values())) != len(topics)
            or len(self.topics) != len(topics)
        ):
            raise ValueError("每个账号需要唯一的 hly- 前缀随机主题")

    @classmethod
    def from_env(cls):
        cfg = configured(["NTFY_URL", "NTFY_TOKEN", "NTFY_TOPICS_FILE"])
        if cfg:
            url, token, filename = cfg
            return cls(
                url, token, json.loads(Path(filename).read_text(encoding="utf-8"))
            )

    def topic(self, name):
        return self.topics.get(name.lower())

    def enqueue(self, db, ids):
        # Save only a recipient and time, in the business transaction. No HTTP in writes.
        id_list = list(dict.fromkeys(ids))
        if not id_list:
            return
        placeholders = ",".join("?" for _ in id_list)
        rows = db.execute(
            f"""SELECT u.id,u.username,s.topic FROM push_subscriptions s
                JOIN users u ON s.uid=u.id WHERE u.active=1 AND u.id IN ({placeholders})""",
            id_list,
        )
        stamp = now()
        db.executemany(
            "INSERT INTO push_queue(uid,created,due) VALUES(?,?,?)",
            (
                (r["id"], stamp, stamp)
                for r in rows
                if r["topic"] == self.topic(r["username"])
            ),
        )

    async def send(self, client, topic):
        try:
            response = await client.post(
                self.url + "/" + topic,
                content=REMINDER.encode("utf-8"),
                headers={
                    "Authorization": "Bearer " + self.token,
                    "Content-Type": "text/plain; charset=utf-8",
                    "X-Firebase": "no",
                    "X-Markdown": "no",
                },
            )
            return response.is_success
        except httpx.HTTPError:
            return False

    async def flush(self, root, client):
        # Re-check the subscription and account just before dispatch.
        with closing(connect(root)) as db:
            ts = now()
            rows = db.execute(
                """SELECT q.id,q.created,q.attempts,u.active,u.username,s.topic
                FROM push_queue q JOIN push_subscriptions s ON q.uid=s.uid
                JOIN users u ON u.id=q.uid WHERE q.due<=? ORDER BY q.due,q.id LIMIT 8""",
                (ts,),
            ).fetchall()

            async def deliver(row):
                if (
                    not row["active"]
                    or row["created"] <= ts - 86400
                    or self.topic(row["username"]) != row["topic"]
                ):
                    return True  # discard stale work, including changed mappings
                return await self.send(client, row["topic"])

            if rows:
                sent = await asyncio.gather(*(deliver(r) for r in rows))
                with write(db):
                    for row, ok in zip(rows, sent):
                        if ok or row["attempts"] >= 4:
                            db.execute(
                                "DELETE FROM push_queue WHERE id=?", (row["id"],)
                            )
                            if not ok:
                                logging.warning(
                                    "ntfy 提醒多次发送失败，站内消息仍可查看"
                                )
                        else:
                            db.execute(
                                "UPDATE push_queue SET attempts=attempts+1,due=? WHERE id=?",
                                (now() + 10 * 4 ** row["attempts"], row["id"]),
                            )
            return len(rows)

    async def worker(self, root):
        async with httpx.AsyncClient(timeout=5, follow_redirects=False) as client:
            while True:
                try:
                    pending = await self.flush(root, client)
                except sqlite3.Error:
                    logging.warning("推送队列暂不可用，稍后重试")
                    pending = 0
                await asyncio.sleep(0.1 if pending == 8 else 1.0)


@router.get("/push")
def status(request: Request, db: DB, me: User):
    service = request.app.state.ntfy
    topic = service and service.topic(me["username"])
    if not topic:
        return {"configured": False}
    subscribed = db.execute(
        "SELECT 1 FROM push_subscriptions WHERE uid=? AND topic=?", (me["id"], topic)
    ).fetchone()
    return {
        "configured": True,
        "server": service.url,
        "topic": topic,
        "enabled": bool(subscribed),
    }


@router.post("/push")
def toggle(payload: OptIn, request: Request, db: DB, me: User):
    service = request.app.state.ntfy
    topic = service and service.topic(me["username"])
    with write(db):
        if payload.enabled:
            check(topic, "此账号尚未分配校内通知主题", 409)
            db.execute(
                "INSERT OR REPLACE INTO push_subscriptions(uid,topic) VALUES(?,?)",
                (me["id"], topic),
            )
        else:
            db.execute("DELETE FROM push_subscriptions WHERE uid=?", (me["id"],))
    return {"enabled": payload.enabled}
