import asyncio
import os
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi import HTTPException
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from db import connect, init
from main import create_app
from push import REMINDER, Ntfy
from storage import Storage, byte_range, service_url


class Integration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.files = tempfile.TemporaryDirectory()
        cls.root = Path(cls.files.name)
        cls.service = Ntfy(
            "https://notify.school.example",
            "test-credential",
            {"student": "hly-aaaaaaaaaaaa", "teacher": "hly-bbbbbbbbbbbb"},
        )
        cls.app = create_app(cls.root, True, False, ntfy=cls.service)
        cls.db = connect(cls.root)
        cls.student = cls.login("student")
        cls.teacher = cls.login("teacher")
        cls.other = cls.login("teacher2")

    @classmethod
    def tearDownClass(cls):
        cls.db.close()
        cls.files.cleanup()

    @classmethod
    def login(cls, user):
        c = TestClient(cls.app, headers={"x-hly": "1"})
        r = c.post("/api/login", json={"username": user, "password": "DemoOnly2026"})
        assert r.is_success, r.text
        return c

    def publish(self, targets=None, **fields):
        data = dict(
            kind="notice",
            title="班级活动",
            body="隐私内容",
            audience={"mode": "students", "ids": targets or [4]},
        )
        data.update(fields)
        return self.teacher.post("/api/posts", json=data)

    def test_origin_login_and_session_revocation(self):
        headers = {"origin": "http://testserver"}
        for client, origin in [
            (self.student, "https://other.example"),
            (TestClient(self.app), "http://testserver"),
        ]:
            with self.assertRaises(WebSocketDisconnect):
                with client.websocket_connect("/api/live", headers={"origin": origin}):
                    self.fail("unexpected connection")
        c = self.login("student")
        with c.websocket_connect("/api/live", headers=headers) as socket:
            self.assertEqual(socket.receive_json(), {"type": "ready"})
            self.assertEqual(self.publish().status_code, 201)
            self.assertEqual(socket.receive_json(), {"type": "refresh"})
            c.post("/api/logout", json={})
            self.publish()
            with self.assertRaises(WebSocketDisconnect) as closed:
                socket.receive_json()
            self.assertEqual(closed.exception.code, 4401)

    def test_push_scope_rollback_retry_and_opt_out(self):
        url = "/api/push"
        self.assertFalse(self.other.get(url).json()["configured"])
        self.assertEqual(self.other.post(url, json={"enabled": True}).status_code, 409)
        self.assertTrue(self.student.post(url, json={"enabled": True}).is_success)
        self.assertNotIn("test-credential", self.student.get(url).text)
        self.assertEqual(self.publish([5]).status_code, 201)
        self.assertEqual(self.publish(media=["bad"]).status_code, 422)
        self.assertEqual(
            self.db.execute("SELECT count(*) FROM push_queue").fetchone()[0], 0
        )
        self.assertEqual(self.publish().status_code, 201)
        attempts = []

        def capture(req):
            attempts.append(req)
            return httpx.Response(503 if len(attempts) == 1 else 200)

        async def verify():
            async with httpx.AsyncClient(
                transport=httpx.MockTransport(capture)
            ) as client:
                self.assertEqual(await self.service.flush(self.root, client), 1)
                self.assertEqual(await self.service.flush(self.root, client), 0)
                self.db.execute("UPDATE push_queue SET due=0")
                self.assertEqual(await self.service.flush(self.root, client), 1)
                self.assertEqual(await self.service.flush(self.root, client), 0)

        asyncio.run(verify())
        self.assertEqual(len(attempts), 2)
        for req in attempts:
            self.assertEqual(req.content.decode(), REMINDER)
            self.assertEqual(req.url.path, "/hly-aaaaaaaaaaaa")
            self.assertEqual(req.headers["X-Firebase"], "no")
        self.publish()
        self.student.post(url, json={"enabled": False})
        self.assertEqual(
            self.db.execute("SELECT count(*) FROM push_queue").fetchone()[0], 0
        )

    def test_statistics_aggregate_and_ownership(self):
        q = [
            dict(label="多选", type="multiple", options=["a", "b", "c"]),
            dict(label="备注", type="long"),
        ]
        post = self.publish(audience={"mode": "all"}, kind="survey", questions=q).json()
        path = f"/api/posts/{post['id']}"
        # The first result on page two must count as well.
        self.db.execute(
            "UPDATE recipients SET answers=?,sent_at=1 WHERE post=? AND uid=60",
            ('[["b"],"机密"]', post["id"]),
        )
        self.db.execute("UPDATE posts SET submitted=1 WHERE id=?", (post["id"],))
        self.student.post(
            path + "/submit", json={"answers": [["a", "b"], "私密回答"]}
        ).raise_for_status()
        uri = path + "/statistics"
        self.assertEqual(self.student.get(uri).status_code, 403)
        self.assertEqual(self.other.get(uri).status_code, 404)
        res = self.teacher.get(uri)
        self.assertNotIn("私密回答", res.text)
        self.assertNotIn("机密", res.text)
        data = res.json()
        self.assertEqual(data["submitted"], 2)
        self.assertEqual(len(data["choices"]), 1)
        self.assertEqual([o["count"] for o in data["choices"][0]["options"]], [1, 2, 0])


class Settings(unittest.TestCase):
    def test_private_services(self):
        for url in [
            "http://school.example",
            "https://x:y@school.example",
            "https://example.org/path",
        ]:
            with self.assertRaises(ValueError):
                service_url(url)
        with self.assertRaises(ValueError):
            Ntfy("https://ntfy.sh", "fake", {"student": "hly-aaaaaaaaaaaa"})
        with self.assertRaises(ValueError):
            Ntfy(
                "https://ntfy.school.example",
                "fake",
                {"a": "hly-aaaaaaaaaaaa", "b": "hly-aaaaaaaaaaaa"},
            )
        with patch.dict(
            os.environ, {"HLY_MINIO_URL": "https://storage.school.example"}, clear=True
        ):
            with self.assertRaises(ValueError):
                Storage.from_env(Path("."))
            with tempfile.TemporaryDirectory() as path:
                self.assertEqual(create_app(path, True).state.storage.default, "local")

    def test_upgrade_existing_attachments(self):
        with tempfile.TemporaryDirectory() as path:
            with closing(sqlite3.connect(Path(path) / "school.sqlite3")) as db:
                db.execute(
                    "CREATE TABLE media(id TEXT PRIMARY KEY,owner INTEGER,type TEXT,created INTEGER,post INTEGER)"
                )
                db.execute("INSERT INTO media VALUES('old',1,'video/mp4',0,77)")
                db.commit()
            init(path)
            init(path)
            with closing(connect(path)) as db:
                row = db.execute(
                    "SELECT backend,poster FROM media WHERE id='old'"
                ).fetchone()
                self.assertEqual(tuple(row), ("local", 0))

    def test_remote_seek(self):
        self.assertEqual(byte_range("bytes=-3", 10), (7, 3))
        self.assertEqual(byte_range("bytes=3-15", 10), (3, 7))
        self.assertEqual(byte_range("bytes=0-0", 10), (0, 1))
        for invalid in ["bytes=10-", "bytes=8-4", "bytes=-", "bytes=0-1,4-5"]:
            with self.assertRaises(HTTPException) as exc:
                byte_range(invalid, 10)
            self.assertEqual(exc.exception.status_code, 416)
