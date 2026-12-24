import io
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from db import connect, now
from main import create_app

PASSWORD = "DemoOnly2026"
HEADER = "账号,姓名,角色,年级,班级,可管理学生账号\n"


class Api(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.app = create_app(cls.temp.name, True, False)
        cls.db = connect(cls.temp.name)
        cls.t = cls.login("teacher")
        cls.other = cls.login("teacher2")
        cls.s = cls.login("student")
        cls.admin = cls.login("admin")

    @classmethod
    def tearDownClass(cls):
        cls.db.close()
        cls.temp.cleanup()

    @classmethod
    def client(cls):
        return TestClient(cls.app, headers={"x-hly": "1"})

    @classmethod
    def login(cls, name, password=PASSWORD):
        client = cls.client()
        result = client.post(
            "/api/login", json={"username": name, "password": password}
        )
        assert result.status_code == 200, result.text
        return client

    def publish(self, audience, **kw):
        payload = dict(kind="notice", title="测试", body="正文", audience=audience)
        payload.update(kw)
        result = self.t.post("/api/posts", json=payload)
        self.assertEqual(result.status_code, 201, result.text)
        return "/api/posts/" + str(result.json()["id"])

    def test_auth(self):
        self.assertEqual(self.client().get("/api/home").status_code, 401)
        for route in ("accounts", "students", "groups"):
            self.assertEqual(self.s.get("/api/" + route).status_code, 403)
        self.assertEqual(
            self.s.post(
                "/api/posts",
                json=dict(kind="news", title="x", body="x", audience={"mode": "all"}),
            ).status_code,
            403,
        )
        self.assertEqual(TestClient(self.app).post("/api/logout").status_code, 403)
        self.assertEqual(self.other.get("/api/accounts").status_code, 403)
        self.assertEqual(self.t.post("/api/accounts/1/reset").status_code, 403)
        self.assertEqual(
            self.admin.post(
                "/api/accounts/1/status", json={"active": False}
            ).status_code,
            403,
        )

    def test_audience(self):
        for a, n in [
            ({"mode": "all"}, 96),
            ({"mode": "grade", "grade": "高一"}, 32),
            ({"mode": "class", "grade": "高二", "room": "2班"}, 16),
            ({"mode": "students", "ids": [4, 4, 5]}, 2),
        ]:
            self.assertEqual(self.t.post("/api/audience", json=a).json()["total"], n)
        self.assertEqual(
            self.other.post("/api/audience", json={"mode": "all"}).json()["total"], 16
        )
        self.assertEqual(
            self.other.post(
                "/api/audience", json={"mode": "students", "ids": [4, 45]}
            ).status_code,
            403,
        )
        self.assertEqual(
            self.t.post("/api/audience", json={"mode": "all", "ids": [4]}).status_code,
            422,
        )

    def test_feedback_concurrency_and_private_reply(self):
        def send(teacher):
            return self.s.post(
                "/api/messages", json=dict(title="反馈", body="建议", teacher=teacher)
            )

        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(send, [2, 2]))
        self.assertEqual(sorted(r.status_code for r in results), [201, 429])
        self.assertEqual(send(3).status_code, 429)
        fid = next(r for r in results if r.status_code == 201).json()["id"]
        path = f"/api/messages/{fid}/reply"
        self.assertFalse(
            any(r["id"] == fid for r in self.other.get("/api/messages").json())
        )
        self.assertEqual(self.other.post(path, json={"body": "收到"}).status_code, 404)
        before = self.s.get("/api/home").json()["feedback"]
        result = self.t.post(path, json={"body": "收到"})
        self.assertEqual(result.json()["total"], 1)
        self.assertEqual(self.t.post(path, json={"body": "重复"}).status_code, 409)
        self.assertEqual(self.s.get("/api/home").json()["feedback"], before + 1)
        self.assertEqual(
            self.s.get("/api/posts/" + str(result.json()["id"])).json()["body"], "收到"
        )
        last = self.db.execute(
            "SELECT created FROM feedback WHERE id=?", (fid,)
        ).fetchone()[0]
        with patch("publishing.now", return_value=last + 3600):
            self.assertEqual(send(3).status_code, 201)

    def test_files(self):
        def upload(content, kind="image/png"):
            return self.t.post(
                "/api/media", content=content, headers={"Content-Type": kind}
            )

        self.assertEqual(upload(b"not an image").status_code, 422)
        self.assertEqual(upload(b"not a movie", "video/mp4").status_code, 422)
        file = io.BytesIO()
        Image.new("RGB", (12, 20)).save(file, "PNG")
        ident = upload(file.getvalue()).json()["id"]
        url = "/api/media/" + ident
        self.assertEqual(self.s.get(url).status_code, 404)
        self.publish({"mode": "students", "ids": [4]}, media=[ident])
        self.assertEqual(self.s.get(url).headers["content-type"], "image/jpeg")
        self.assertEqual(
            self.s.get(url, headers={"Range": "bytes=0-10"}).status_code, 206
        )
        self.assertEqual(self.other.get(url).status_code, 404)
        self.assertEqual(self.t.delete(url).status_code, 404)
        self.assertEqual(upload(b"<svg/>", "image/svg+xml").status_code, 415)

    def test_forms(self):
        questions = [
            dict(label="文字", type="short"),
            dict(label="选项", type="multiple", options=["A", "B"]),
            dict(label="选项", type="single", options=["是", "否"]),
            dict(label="备注", type="long", required=False),
        ]
        path = self.publish(
            dict(mode="students", ids=[4]),
            kind="survey",
            questions=questions,
            deadline=now() + 200,
        )
        before = self.s.get("/api/home").json()["pending"]

        def submit(answers):
            return self.s.post(path + "/submit", json={"answers": answers})

        for answers in [
            [],
            ["", ["A"], "是", None],
            ["a", ["X"], "是", None],
            ["a", ["A", "A"], "是", None],
            ["a", ["A"], "x", ""],
        ]:
            self.assertEqual(submit(answers).status_code, 422)
        valid = ["abc", ["A", "B"], "是", None]
        with patch("publishing.now", return_value=now() + 300):
            self.assertEqual(submit(valid).status_code, 409)
        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(
                sorted(r.status_code for r in pool.map(submit, [valid, valid])),
                [200, 409],
            )
        self.assertEqual(self.s.get("/api/home").json()["pending"], before - 1)
        self.assertEqual(self.s.get(path + "/results").status_code, 403)
        self.assertEqual(self.other.get(path + "/results").status_code, 404)
        self.assertEqual(self.t.get(path + "/results").json()[0]["answers"], valid)
        self.assertEqual(self.t.get(path).json()["submitted"], 1)

    def test_import(self):
        url = "/api/accounts/import"
        line = "user01,测试,学生,高二,1班,否\n"
        for text, status in [
            (line + line, 422),
            (line + "teacher,重名,学生,高一,1班,否", 409),
            ("root1,测试,管理员,,,是", 422),
            ("root1,测试,教师,,,是", 403),
        ]:
            self.assertEqual(
                self.t.post(url, json={"csv": HEADER + text}).status_code, status
            )
        self.assertEqual(self.t.get("/api/accounts?q=user01").json()["total"], 0)
        result = self.t.post(url, json={"csv": HEADER + line})
        pwd = result.json()[0]["password"]
        c = self.login("user01", pwd)
        uid = c.get("/api/me").json()["id"]
        self.assertEqual(c.get("/api/posts").status_code, 403)
        self.assertEqual(
            c.post(
                "/api/password", json={"old": pwd, "new": "different-pwd"}
            ).status_code,
            200,
        )
        self.assertEqual(c.get("/api/me").status_code, 401)
        c = self.login("user01", "different-pwd")
        self.assertEqual(c.get("/api/posts").json(), [])
        account = f"/api/accounts/{uid}"
        self.assertEqual(self.t.post(account + "/reset").status_code, 200)
        self.assertEqual(c.get("/api/me").status_code, 401)
        self.assertEqual(
            self.t.post(account + "/status", json={"active": False}).status_code, 200
        )

    def test_read(self):
        path = self.publish({"mode": "students", "ids": [5]})
        self.assertEqual(self.s.get(path).status_code, 404)
        self.assertEqual(self.s.post(path + "/read").status_code, 404)
        path = self.publish({"mode": "all"}, body="长" * 100000)
        before = self.s.get("/api/home").json()["notices"]
        self.assertNotIn("total", self.s.get(path).json())
        for _ in range(2):
            self.assertEqual(self.s.post(path + "/read").status_code, 200)
        self.assertEqual(self.t.get(path).json()["reads"], 1)
        self.assertEqual(self.s.get("/api/home").json()["notices"], before - 1)

    def test_throttle(self):
        c = self.client()
        for i in range(9):
            r = c.post("/api/login", json=dict(username="nobody", password="bad"))
            self.assertEqual(r.status_code, 401 if i < 8 else 429)

    def test_login_input_is_never_sql(self):
        c = self.client()
        for username, password in [
            ("admin' --", PASSWORD),
            ("' OR 1=1 --", PASSWORD),
            ("admin", "' OR 'a'='a"),
            ("admin'; DROP TABLE users;--", "test"),
        ]:
            response = c.post(
                "/api/login", json={"username": username, "password": password}
            )
            self.assertEqual(response.status_code, 401)
            self.assertNotIn("hly", response.cookies)
            self.assertEqual(c.get("/api/me").status_code, 401)
        self.assertEqual(self.admin.get("/api/me").json()["role"], "admin")

    def test_management_batch(self):
        path = "/api/accounts/batch"
        self.assertEqual(
            self.t.post(path, json={"ids": [6, 7, 1], "action": "disable"}).status_code,
            403,
        )
        self.assertEqual(
            self.db.execute(
                "SELECT sum(active) FROM users WHERE id IN (6,7)"
            ).fetchone()[0],
            2,
        )
        for action, value in [("disable", 0), ("enable", 2)]:
            self.assertEqual(
                self.t.post(path, json={"ids": [6, 7, 7], "action": action}).json()[
                    "total"
                ],
                2,
            )
            self.assertEqual(
                self.db.execute(
                    "SELECT sum(active) FROM users WHERE id IN (6,7)"
                ).fetchone()[0],
                value,
            )
        result = self.admin.post(path, json={"ids": [6, 7], "action": "reset"}).json()
        self.assertEqual(len(set(x["password"] for x in result["credentials"])), 2)
        self.assertEqual(
            self.db.execute(
                "SELECT sum(must_change) FROM users WHERE id IN (6,7)"
            ).fetchone()[0],
            2,
        )


class Deployment(unittest.TestCase):
    def test_non_demo_and_secure_cookie(self):
        from db import password_hash

        with tempfile.TemporaryDirectory() as root:
            c = TestClient(
                create_app(root), base_url="https://testserver", headers={"x-hly": "1"}
            )
            self.assertFalse(c.get("/api/config").json()["demo"])
            self.assertEqual(
                c.post(
                    "/api/login", json={"username": "admin", "password": PASSWORD}
                ).status_code,
                401,
            )
            db = connect(root)
            self.assertEqual(db.execute("SELECT count(*) FROM users").fetchone()[0], 0)
            db.execute(
                "INSERT INTO users(username,name,role,password) VALUES('admin','管理','admin',?)",
                (password_hash("test-only-credential"),),
            )
            db.close()
            r = c.post(
                "/api/login",
                json={"username": "admin", "password": "test-only-credential"},
            )
            cookie = r.headers["set-cookie"].lower()
            for flag in ["secure", "httponly", "samesite=strict"]:
                self.assertIn(flag, cookie)
            self.assertEqual(c.get("/api/accounts").json()["total"], 1)
            self.assertEqual(c.get("/static/../data/school.sqlite3").status_code, 404)
            self.assertEqual(c.post("/api/logout").status_code, 200)
            self.assertEqual(c.get("/api/me").status_code, 401)

    def test_valid_video_and_private_range(self):
        import shutil
        import subprocess

        if not shutil.which("ffmpeg"):
            self.skipTest("需要 FFmpeg 生成测试视频")
        # FFmpeg may lack write access to the system %TEMP% on locked-down
        # Windows machines; keep the scratch video next to the project instead.
        scratch = Path(__file__).resolve().parents[1] / ".tmp"
        scratch.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(dir=scratch) as root:
            path = root + "/sample.mp4"
            subprocess.run(
                [
                    "ffmpeg",
                    "-v",
                    "error",
                    "-f",
                    "lavfi",
                    "-i",
                    "color=size=96x96:duration=1",
                    "-c:v",
                    "mpeg4",
                    path,
                ],
                check=True,
            )
            app = create_app(root, True, False)

            def login(name):
                c = TestClient(app, headers={"x-hly": "1"})
                self.assertEqual(
                    c.post(
                        "/api/login", json={"username": name, "password": PASSWORD}
                    ).status_code,
                    200,
                )
                return c

            teacher, student = login("teacher"), login("student")
            with open(path, "rb") as src:
                content = src.read()
            result = teacher.post(
                "/api/media", content=content, headers={"content-type": "video/mp4"}
            )
            self.assertEqual(result.status_code, 201, result.text)
            ident = result.json()["id"]
            url = "/api/media/" + ident
            self.assertEqual(student.get(url).status_code, 404)
            self.assertEqual(student.get(url + "/poster").status_code, 404)
            self.assertEqual(
                Image.open(io.BytesIO(teacher.get(url + "/poster").content)).size,
                (96, 96),
            )
            r = teacher.post(
                "/api/posts",
                json={
                    "kind": "news",
                    "title": "视频",
                    "media": [ident],
                    "audience": {"mode": "students", "ids": [4]},
                },
            )
            self.assertEqual(r.status_code, 201, r.text)
            response = student.get(url, headers={"range": "bytes=2-16"})
            self.assertEqual(response.status_code, 206)
            final = student.get(url).content
            self.assertEqual(response.content, final[2:17])
            self.assertNotEqual(content, final)
            self.assertIn(b"avc1", final)
            self.assertLess(final.index(b"moov"), final.index(b"mdat"))
            self.assertEqual(
                student.get(url + "/poster").headers["content-type"], "image/jpeg"
            )
