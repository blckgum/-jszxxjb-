import io
import tempfile
import time
import unittest
from contextlib import closing

from fastapi.testclient import TestClient
from openpyxl import load_workbook

from accounts import HEADER
from db import connect, now
from main import create_app
from spreadsheets import XLSX


class Extensions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = tempfile.TemporaryDirectory()
        cls.addClassCleanup(folder.cleanup)
        cls.root = folder.name
        cls.app = create_app(cls.root, True, False)

    def login(self, user, app=None):
        client = TestClient(app or self.app, headers={"x-hly": "1"})
        self.addCleanup(client.close)
        client.post(
            "/api/login", json={"username": user, "password": "DemoOnly2026"}
        ).raise_for_status()
        return client

    def test_scheduled_restart_with_reserved_attachment(self):
        teacher = self.login("teacher")
        student = self.login("student")
        upload = teacher.post(
            "/api/media",
            content="定时附件".encode(),
            headers={"content-type": "text/plain"},
        )
        upload.raise_for_status()
        media = upload.json()["id"]
        payload = {
            "title": "测试重启后的定时发布",
            "kind": "notice",
            "publish_at": now() + 180,
            "audience": {"mode": "class", "grade": "高一", "room": "1班"},
            "media": [media],
        }
        job = teacher.post("/api/scheduled-posts", json=payload)
        job.raise_for_status()
        ident = job.json()["id"]
        job_path = f"/api/scheduled-posts/{ident}"
        self.assertEqual(self.login("teacher2").delete(job_path).status_code, 404)
        self.assertEqual(student.get("/api/scheduled-posts").status_code, 403)
        self.assertEqual(student.get(f"/api/media/{media}").status_code, 404)
        self.assertEqual(teacher.delete(f"/api/media/{media}").status_code, 404)
        second_job = teacher.post("/api/scheduled-posts", json=payload)
        self.assertEqual(second_job.status_code, 422)
        with closing(connect(self.root)) as db:
            db.execute(
                "UPDATE scheduled_posts SET due=? WHERE id=?", (now() - 1, ident)
            )
            db.execute("UPDATE media SET created=? WHERE id=?", (now() - 90000, media))
        # A new app reopens the original database and prunes stale temporary media.
        restarted = create_app(self.root, True, False)
        with TestClient(restarted):
            cutoff = time.monotonic() + 8
            while True:
                jobs = teacher.get("/api/scheduled-posts").json()
                job = next(row for row in jobs if row["id"] == ident)
                if job["post"]:
                    break
                self.assertIsNone(job["error"])
                self.assertLess(time.monotonic(), cutoff)
                time.sleep(0.1)
            self.assertEqual(teacher.delete(job_path).status_code, 404)
            response = student.get(f"/api/posts/{job['post']}")
            response.raise_for_status()
            self.assertEqual(response.json()["media"][0]["id"], media)
            self.assertEqual(student.get(f"/api/media/{media}").text, "定时附件")
        with closing(connect(self.root)) as db:
            self.assertEqual(
                db.execute(
                    "SELECT count(*) FROM posts WHERE title=?", (payload["title"],)
                ).fetchone()[0],
                1,
            )

        path = f"/api/posts/{job['post']}"
        teacher.patch(path, json={"title": "新标题", "revision": 1}).raise_for_status()
        jobs = teacher.get("/api/scheduled-posts").json()
        self.assertEqual(next(j for j in jobs if j["id"] == ident)["title"], "新标题")
        self.assertEqual(teacher.delete(path + "?revision=1").status_code, 409)
        teacher.delete(path + "?revision=2").raise_for_status()
        self.assertFalse(
            any(j["id"] == ident for j in teacher.get("/api/scheduled-posts").json())
        )

    def test_form_submission_matches_displayed_revision(self):
        teacher = self.login("teacher")
        student = self.login("student")
        uid = student.get("/api/me").json()["id"]
        question = {
            "type": "single",
            "label": "参加篮球社吗？",
            "options": ["是", "否"],
        }
        post = teacher.post(
            "/api/posts",
            json={
                "title": "社团问卷",
                "kind": "survey",
                "audience": {"mode": "students", "ids": [uid]},
                "questions": [question],
            },
        )
        post.raise_for_status()
        path = f"/api/posts/{post.json()['id']}"
        before = student.get(path).json()["revision"]
        teacher.patch(
            path,
            json={
                "title": "社团问卷",
                "revision": before,
                "questions": [{**question, "label": "参加足球社吗？"}],
            },
        ).raise_for_status()
        for stale in ({"revision": before}, {}):
            result = student.post(path + "/submit", json={"answers": ["是"], **stale})
            self.assertEqual(result.status_code, 409)
        self.assertIsNone(teacher.get(path + "/results").json()[0]["answers"])
        after = student.get(path).json()["revision"]
        student.post(
            path + "/submit", json={"answers": ["否"], "revision": after}
        ).raise_for_status()
        self.assertEqual(teacher.get(path + "/results").json()[0]["answers"], ["否"])

    def test_rename_preserves_imported_titles(self):
        admin = self.login("admin")
        text = ",".join(HEADER + ["职务"]) + "\n"
        text += "leader01,学生甲,学生,高一,1班,否,班长|副主席\n"
        text += "office01,教师甲,教师,,,否,主任\n"
        admin.post("/api/accounts/import", json={"csv": text}).raise_for_status()
        for username in ("leader01", "office01"):
            old = admin.get("/api/accounts", params={"q": username}).json()["items"][0]
            updated = admin.patch(f"/api/accounts/{old['id']}", json={"name": "新姓名"})
            updated.raise_for_status()
            for key in ("titles", "department", "duty", "grade", "room", "perms"):
                self.assertEqual(updated.json()[key], old[key])

    def test_teacher_scope_must_have_matching_fields(self):
        admin = self.login("admin")
        base = {"role": "teacher", "username": "scope01", "name": "测试教师"}
        for scope, grade in (("grade", ""), ("class", "高一")):
            data = {
                **base,
                "grade": grade,
                "perms": {"publish": True, "publish_scope": scope},
            }
            self.assertEqual(admin.post("/api/accounts", json=data).status_code, 422)
        created = admin.post("/api/accounts", json={**base, "grade": "高一"})
        created.raise_for_status()
        user = created.json()["user"]
        self.assertEqual(user["perms"]["publish_scope"], "grade")
        path = f"/api/accounts/{user['id']}"
        self.assertEqual(
            admin.patch(path, json={"name": base["name"], "grade": ""}).status_code, 422
        )
        admin.patch(
            path,
            json={
                "name": base["name"],
                "grade": "",
                "perms": {**user["perms"], "publish_scope": "all"},
            },
        ).raise_for_status()

    def test_xlsx_import_export_and_access_control(self):
        admin = self.login("admin")
        student = self.login("student")
        teacher = self.login("teacher2")
        self.assertEqual(student.get("/api/accounts/xlsx/template").status_code, 403)
        book = load_workbook(
            io.BytesIO(admin.get("/api/accounts/xlsx/template").content)
        )
        self.addCleanup(book.close)
        row = ["xlsx001", "测试学生", "学生", "高一", "1班", "否", "班长", ""]
        book.active.append(row)

        def preview():
            content = io.BytesIO()
            book.save(content)
            return admin.post(
                "/api/accounts/xlsx/preview",
                content=content.getvalue(),
                headers={"content-type": XLSX},
            )

        response = preview()
        response.raise_for_status()
        admin.post("/api/accounts/import", json=response.json()).raise_for_status()
        book.active["B2"] = "=1+1"
        self.assertEqual(preview().status_code, 422)
        book.active["B2"] = "测试学生"
        exported = admin.get("/api/accounts/xlsx/export")
        exported.raise_for_status()
        result = load_workbook(io.BytesIO(exported.content), read_only=True)
        self.addCleanup(result.close)
        values = list(result.active.values)
        self.assertEqual(list(values[0][:6]), HEADER)
        self.assertTrue(any(r[:7] == tuple(row[:7]) for r in values))
        self.assertNotIn("admin", [row[0] for row in values])
        # Results export uses the same scope as the teacher's result detail.
        post = admin.post(
            "/api/posts",
            json={
                "title": "导出回归",
                "body": "测试",
                "kind": "survey",
                "audience": {"mode": "all"},
                "questions": [{"label": "意见", "type": "short"}],
            },
        )
        post.raise_for_status()
        pid = post.json()["id"]
        student.post(
            f"/api/posts/{pid}/submit", json={"answers": ["=1+1"]}
        ).raise_for_status()
        path = f"/api/posts/{pid}/results.xlsx"
        self.assertEqual(student.get(path).status_code, 403)
        self.assertEqual(teacher.get(path).status_code, 404)
        exported = admin.get(path)
        exported.raise_for_status()
        answers = load_workbook(io.BytesIO(exported.content), read_only=True)
        self.addCleanup(answers.close)
        selected = next(
            r for r in answers.active.iter_rows() if r[1].value == "student"
        )
        self.assertEqual(selected[-1].value, "=1+1")
        self.assertEqual(selected[-1].data_type, "s")
