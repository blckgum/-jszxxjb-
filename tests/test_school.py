import io
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from db import connect
from main import create_app

HEADER = "账号,姓名,角色,年级,班级,可管理学生账号,职务,头像\n"


class School(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.files = tempfile.TemporaryDirectory()
        cls.root = Path(cls.files.name)
        cls.app = create_app(cls.root, True, False)
        cls.db = connect(cls.root)
        cls.teacher = cls.login("teacher")
        cls.other = cls.login("teacher2")
        cls.student = cls.login("student")
        cls.admin = cls.login("admin")
        cls.guest = TestClient(cls.app, headers={"x-hly": "1"})

    @classmethod
    def tearDownClass(cls):
        cls.db.close()
        cls.files.cleanup()

    @classmethod
    def login(cls, user, pwd="DemoOnly2026"):
        c = TestClient(cls.app, headers={"x-hly": "1"})
        c.post(
            "/api/login", json={"username": user, "password": pwd}
        ).raise_for_status()
        return c

    def article(self, **kw):
        p = dict(kind="news", title="测试", body="正文", audience={"mode": "all"})
        p.update(kw)
        return p

    def test_guest_isolation(self):
        for route in [
            "posts",
            "home",
            "accounts",
            "messages",
            "teachers",
            "me",
            "push",
        ]:
            self.assertEqual(self.guest.get("/api/" + route).status_code, 401)
        self.assertEqual(
            self.guest.post("/api/posts", json=self.article()).status_code, 401
        )
        for p in [
            self.article(kind="notice", public=True),
            self.article(public=True, audience={"mode": "grade", "grade": "高一"}),
        ]:
            self.assertEqual(self.teacher.post("/api/posts", json=p).status_code, 403)
        self.assertEqual(
            self.other.post("/api/posts", json=self.article(public=True)).status_code,
            403,
        )
        for p in [self.article(), self.article(kind="notice")]:
            pid = self.teacher.post("/api/posts", json=p).json()["id"]
            self.assertEqual(self.guest.get(f"/api/guest/news/{pid}").status_code, 404)
            self.assertNotIn(
                pid, [r["id"] for r in self.guest.get("/api/guest/news").json()]
            )

    def test_guest_visibility_uses_scope_not_label(self):
        # A CSV-supplied grade label must never determine publication rights.
        row = "user021,示例,新疆籍学生,全体学生,1班,否,,"
        self.teacher.post(
            "/api/accounts/import", json={"csv": HEADER + row}
        ).raise_for_status()
        post = self.article(audience={"mode": "grade", "grade": "全体学生"})
        pid = self.teacher.post("/api/posts", json=post).json()["id"]
        r = self.teacher.patch(
            f"/api/posts/{pid}", json={"title": "测试", "body": "正文", "public": True}
        )
        self.assertEqual(r.status_code, 403)
        self.assertEqual(self.guest.get(f"/api/guest/news/{pid}").status_code, 404)

    def test_public_media_edit_delete(self):
        f = io.BytesIO()
        Image.new("RGB", (16, 20)).save(f, "PNG")
        ident = self.teacher.post(
            "/api/media", content=f.getvalue(), headers={"content-type": "image/png"}
        ).json()["id"]
        pid = self.teacher.post(
            "/api/posts", json=self.article(media=[ident], public=True)
        ).json()["id"]
        uri = f"/api/posts/{pid}"
        url = f"/api/guest/news/{pid}"
        image = url + "/media/" + ident
        self.assertEqual(self.guest.get(image).status_code, 200)
        self.assertEqual(self.guest.get("/api/media/" + ident).status_code, 401)
        self.assertNotIn("total", self.guest.get(url).json())
        data = {"title": "更新", "body": "正文", "revision": 1, "public": False}
        for client in (self.other, self.student):
            self.assertIn(client.patch(uri, json=data).status_code, [403, 404])
            self.assertIn(client.delete(uri).status_code, [403, 404])
        self.student.post(uri + "/read", json={}).raise_for_status()
        self.teacher.patch(uri, json=data).raise_for_status()
        self.assertIsNone(self.student.get(uri).json()["read_at"])
        self.assertEqual(self.teacher.patch(uri, json=data).status_code, 409)
        self.assertEqual(self.guest.get(url).status_code, 404)
        self.assertEqual(self.guest.get(image).status_code, 404)
        self.teacher.delete(uri).raise_for_status()
        for route in (
            uri,
            uri + "/results",
            uri + "/statistics",
            "/api/media/" + ident,
        ):
            self.assertEqual(self.teacher.get(route).status_code, 404)
        self.assertEqual(self.student.get(uri).status_code, 404)
        self.assertFalse((self.root / "media" / ident).exists())

    def test_profiles_and_recovery(self):
        row = "user020,陈同学,新疆籍学生,高一,2班,否,班长|副主席,陈"
        data = {"csv": HEADER + row}
        result = self.teacher.post("/api/accounts/import", json=data)
        pwd = result.json()[0]["password"]
        client = self.login("user020", pwd)
        self.assertEqual(client.get("/api/me").json()["must_change"], 1)
        self.assertEqual(
            client.post("/api/me/duty", json={"duty": "班长"}).status_code, 403
        )
        client.post(
            "/api/password", json={"old": pwd, "new": "changed-password"}
        ).raise_for_status()
        client = self.login("user020", "changed-password")
        self.assertEqual(
            client.post("/api/me/duty", json={"duty": "主席"}).status_code, 403
        )
        client.post("/api/me/duty", json={"duty": "副主席"}).raise_for_status()
        self.assertEqual(client.get("/api/me").json()["duty"], "副主席")
        self.assertEqual(
            client.post("/api/accounts/profiles", json=data).status_code, 403
        )
        self.teacher.post(
            "/api/accounts/profiles",
            json={
                "csv": HEADER
                + row.replace("陈同学", "陈同学甲").replace("班长|副主席", "副部长")
            },
        ).raise_for_status()
        me = client.get("/api/me").json()
        self.assertEqual((me["name"], me["avatar"], me["duty"]), ("陈同学甲", "陈", ""))
        self.assertEqual(client.get("/api/accounts").status_code, 403)
        for name in ("user020", "invalid"):
            self.assertEqual(
                self.guest.post("/api/recovery", json={"username": name}).json(),
                {"ok": True},
            )
        acc = self.teacher.get("/api/accounts?q=user020").json()["items"][0]
        self.assertTrue(acc["recovery_at"])
        self.teacher.post(
            f"/api/accounts/{acc['id']}/reset", json={}
        ).raise_for_status()
        self.assertEqual(client.get("/api/me").status_code, 401)
        self.assertIsNone(
            self.teacher.get("/api/accounts?q=user020").json()["items"][0][
                "recovery_at"
            ]
        )

    def test_teacher_titles(self):
        line = "teach020,杨老师,教师,高一,1班,否,主任|副主任|内派教师|班主任,杨"
        self.assertEqual(
            self.teacher.post(
                "/api/accounts/import", json={"csv": HEADER + line}
            ).status_code,
            403,
        )
        self.admin.post(
            "/api/accounts/import", json={"csv": HEADER + line}
        ).raise_for_status()
        u = self.admin.get("/api/accounts?q=teach020").json()["items"][0]
        self.assertEqual(
            u["duties"],
            "民族教育管理办公室主任|民族教育管理办公室副主任|内派教师|班主任",
        )
        self.assertFalse(u["manager"])

    def test_recall_preserves_feedback_cooldown(self):
        msg = dict(title="建议", body="图书馆", teacher=2)
        fid = self.student.post("/api/messages", json=msg).json()["id"]
        path = f"/api/messages/{fid}"
        pid = self.teacher.post(path + "/reply", json={"body": "已收到"}).json()["id"]
        self.assertEqual(self.other.delete(path).status_code, 403)
        self.student.delete(path).raise_for_status()
        self.assertEqual(self.student.get(path).status_code, 404)
        self.assertEqual(self.student.get(f"/api/posts/{pid}").status_code, 404)
        self.assertEqual(self.student.post("/api/messages", json=msg).status_code, 429)

    def test_moderation_guest_and_student(self):
        pid = self.teacher.post("/api/posts", json=self.article(public=True)).json()[
            "id"
        ]
        path = f"/api/moderation/posts/{pid}/review"
        body = {"status": "rejected"}
        self.assertEqual(self.teacher.post(path, json=body).status_code, 403)
        self.admin.post(path, json=body).raise_for_status()
        self.assertEqual(self.student.get(f"/api/posts/{pid}").status_code, 404)
        self.assertEqual(self.guest.get(f"/api/guest/news/{pid}").status_code, 404)
        self.admin.post(path, json={"status": "approved"}).raise_for_status()
        self.student.get(f"/api/posts/{pid}").raise_for_status()
        self.admin.delete(f"/api/posts/{pid}").raise_for_status()
        self.assertEqual(self.guest.get(f"/api/guest/news/{pid}").status_code, 404)

    def test_roster_tool(self):
        from roster import process

        source = self.root / "input.csv"
        out = self.root / "credentials.csv"
        row = "user022,示例甲,新疆籍学生,高一,1班,否,班长,甲"
        source.write_text(HEADER + row, encoding="utf-8")
        with TestClient(self.app) as client:
            self.assertEqual(process(client, "teacher", "DemoOnly2026", source, out), 1)
            self.assertTrue(
                out.read_text(encoding="utf-8-sig").startswith(
                    "账号,临时密码\nuser022,"
                )
            )
            source.write_text(
                HEADER + row.replace("示例甲", "示例乙"), encoding="utf-8"
            )
            self.assertEqual(process(client, "teacher", "DemoOnly2026", source), 1)
            self.assertEqual(client.get("/api/me").status_code, 401)
        user = self.teacher.get("/api/accounts?q=user022").json()["items"][0]
        self.assertEqual((user["name"], user["titles"]), ("示例乙", ["班长"]))
