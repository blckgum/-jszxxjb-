import tempfile
import unittest
from contextlib import closing

from fastapi.testclient import TestClient

from admin_store import register
from db import connect, init, password_hash
from main import create_app


class BackOffice(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = directory.name
        self.app = create_app(self.root, secure=False)
        self.db = connect(self.root)
        self.addCleanup(self.db.close)
        self.client = TestClient(self.app, headers={"x-hly": "1"})
        self.pwd = "LocalTestingOnly123"
        self.verifier = password_hash(self.pwd)
        register(self.db, "operator", "管理", self.verifier)

    def login(self, name="operator", password=None):
        return self.client.post(
            "/api/login", json={"username": name, "password": password or self.pwd}
        )

    def test_vault(self):
        register(self.db, "pending", "预留")
        self.assertEqual(self.login("pending").status_code, 401)
        register(self.db, "pending", "预留", self.verifier, activate=True)
        self.assertFalse(self.login("pending").json()["must_change"])
        new = self.pwd + "changed"
        self.client.post(
            "/api/password", json={"old": self.pwd, "new": new}
        ).raise_for_status()
        self.assertEqual(self.client.get("/api/me").status_code, 401)
        self.assertEqual(self.login("pending").status_code, 401)
        self.login("pending", new).raise_for_status()
        self.assertFalse(
            self.db.execute("SELECT 1 FROM users WHERE password<>''").fetchone()
        )

    def test_upgrade(self):
        self.db.execute(
            "INSERT INTO users(username,name,role,password,must_change) VALUES('legacy','管理','admin',?,1)",
            (self.verifier,),
        )
        init(self.root)
        init(self.root)
        self.assertFalse(self.login("legacy").json()["must_change"])
        with closing(connect(self.root)) as c:
            self.assertEqual(
                c.execute(
                    "SELECT password FROM users WHERE username='legacy'"
                ).fetchone()[0],
                "",
            )
            self.assertFalse(c.execute("PRAGMA foreign_key_check").fetchall())
            for schema in ("main", "vault"):
                self.assertEqual(
                    c.execute(f"PRAGMA {schema}.integrity_check").fetchone()[0], "ok"
                )

    def test_duties(self):
        self.db.executemany(
            "INSERT INTO users(username,name,role,password,grade,room,manager) VALUES(?,'测试',?,?,'高一',?,?)",
            [
                (u, r, self.verifier, room, int(r == "teacher"))
                for u, r, room in [
                    ("first", "student", "1班"),
                    ("second", "student", "1班"),
                    ("teacher", "teacher", "1班"),
                    ("third", "student", "2班"),
                ]
            ],
        )

        def batch(ids, duties):
            return self.client.post(
                "/api/accounts/batch",
                json=dict(action="duties", ids=ids, duties=duties),
            )

        self.login().raise_for_status()
        self.assertEqual(batch([2, 4], ["主席"]).status_code, 422)
        self.assertEqual(batch([2], ["班主任"]).status_code, 422)
        self.login("teacher").raise_for_status()
        self.assertEqual(batch([2, 5], ["班长"]).status_code, 403)
        self.assertEqual(
            self.db.execute("SELECT titles FROM users WHERE id=2").fetchone()[0], "[]"
        )
        self.assertEqual(batch([2, 3, 2], ["班长", "部长"]).json()["total"], 2)
        self.login("first").raise_for_status()
        self.assertEqual(batch([3], []).status_code, 403)
        self.client.post("/api/me/duty", json={"duty": "部长"}).raise_for_status()
        self.login().raise_for_status()
        batch([2, 3], []).raise_for_status()
        self.assertFalse(
            self.db.execute(
                "SELECT 1 FROM users WHERE role='student' AND (duty<>'' OR titles<>'[]' OR manager)"
            ).fetchone()
        )

    def test_files(self):
        self.login().raise_for_status()
        for mime, raw in [
            ("text/plain", b"Hello"),
            ("text/csv", b"a,b"),
            ("application/pdf", b"%PDF-1.4\n%%EOF"),
        ]:

            def upload(body):
                return self.client.post(
                    "/api/media", headers={"content-type": mime}, content=body
                )

            self.assertEqual(upload(b"\0").status_code, 422)
            path = "/api/media/" + upload(raw).json()["id"]
            self.assertEqual(self.client.get(path).content, raw)
            self.assertEqual(TestClient(self.app).get(path).status_code, 401)
            self.assertEqual(
                self.client.get(path, headers={"Range": "bytes=0-1"}).content, raw[:2]
            )
