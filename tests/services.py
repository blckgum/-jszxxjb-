"""Optional end-to-end test on two disposable loopback-only services.

Uses local Docker images, temporary test credentials and a fresh database.
No production service or account is contacted.
"""

import io
import json
import os
import re
import secrets
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

import httpx
from fastapi.testclient import TestClient
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from main import create_app
from push import REMINDER, Ntfy
from storage import Storage


def docker(*args, **env):
    return subprocess.check_output(
        ["docker", *args],
        text=True,
        env={**os.environ, **env},
        stderr=subprocess.STDOUT,
    ).strip()


@contextmanager
def service(image, port, options, command, path, **env):
    flags = []
    for name in env:
        flags.extend(["-e", name])
    cid = docker(
        "run",
        "--rm",
        "-d",
        "-p",
        f"127.0.0.1::{port}",
        *flags,
        *options,
        image,
        *command,
        **env,
    ).splitlines()[-1]
    try:
        url = "http://" + docker("port", cid, f"{port}/tcp").splitlines()[0]
        assert url.startswith("http://127.0.0.1:")
        for _ in range(70):
            try:
                if httpx.get(url + path, timeout=1).is_success:
                    yield cid, url
                    return
            except httpx.HTTPError:
                pass
            time.sleep(0.2)
        raise RuntimeError(f"{image} failed to start")
    finally:
        docker("stop", "-t", "2", cid)


def as_user(app, name):
    client = TestClient(app, headers={"x-hly": "1"})
    assert (
        client.post(
            "/api/login", json={"username": name, "password": "DemoOnly2026"}
        ).status_code
        == 200
    )
    return client


def exercise(root, storage, ntfy):
    image = io.BytesIO()
    Image.new("RGB", (300, 160), "red").save(image, format="PNG")
    url = "/api/media"
    app = create_app(root, True, False, storage=storage, ntfy=ntfy)
    with TestClient(app):
        t = as_user(app, "teacher")
        s = as_user(app, "student")
        assert s.get("/api/push").json()["configured"]
        assert s.post("/api/push", json={"enabled": True}).is_success
        assert not t.get("/api/push").json()["configured"]
        ident = t.post(
            url, content=image.getvalue(), headers={"Content-Type": "image/png"}
        ).json()["id"]
        item = url + "/" + ident
        assert not (root / "media" / ident).exists()
        assert storage.client.stat_object(storage.bucket, ident).size > 0
        assert s.get(item).status_code == 404
        r = t.post(
            "/api/posts",
            json={
                "kind": "notice",
                "title": "不应出现在设备上的标题",
                "media": [ident],
                "audience": {"mode": "students", "ids": [4]},
            },
        )
        assert r.status_code == 201, r.text
        data = s.get(item).content
        assert Image.open(io.BytesIO(data)).size == (300, 160)
        for header, expected in [
            ("bytes=1-3", data[1:4]),
            ("bytes=-8", data[-8:]),
            ("bytes=120-", data[120:]),
        ]:
            res = s.get(item, headers={"Range": header})
            assert res.status_code == 206 and res.content == expected
        assert s.get(item, headers={"Range": "bytes=999999-"}).status_code == 416
        assert as_user(app, "teacher2").get(item).status_code == 404
        unused = t.post(
            url, content=image.getvalue(), headers={"Content-Type": "image/png"}
        ).json()["id"]
        assert t.delete(url + "/" + unused).is_success
        assert not list(storage.client.list_objects(storage.bucket, prefix=unused))
        print("MinIO upload, protected read, Range, deletion passed")
        topic = ntfy.topic("student")
        endpoint = ntfy.url + "/" + topic + "/json?poll=1"
        assert httpx.get(endpoint).status_code in [401, 403]
        for _ in range(50):
            r = httpx.get(endpoint, headers={"Authorization": "Bearer " + ntfy.token})
            if r.text.strip():
                break
            time.sleep(0.2)
        assert r.is_success and r.text.strip()
        message = json.loads(r.text.strip())
        assert message["message"] == REMINDER and not message.get("title")
        assert not any(
            w in r.text for w in ("陈老师", "林小禾", "不应出现在", "student")
        )
        assert s.post("/api/push", json={"enabled": False}).is_success
        print(
            "Authenticated ntfy private delivery, content minimization and unsubscribe passed"
        )


if __name__ == "__main__":
    with (
        tempfile.TemporaryDirectory() as work,
        service(
            "bitnamilegacy/minio:2025.7.23",
            9000,
            ["--entrypoint", "/opt/bitnami/minio/bin/minio"],
            [
                "server",
                "/tmp/hly-test",
                "--address",
                ":9000",
                "--console-address",
                ":9001",
            ],
            "/minio/health/ready",
            MINIO_ROOT_USER="testuser",
            MINIO_ROOT_PASSWORD=(password := secrets.token_hex(16)),
            MINIO_UPDATE="off",
        ) as (_, store_url),
        service(
            "binwiederhier/ntfy:v2.14.0",
            80,
            [],
            ["serve"],
            "/v1/health",
            NTFY_AUTH_FILE="/tmp/auth.db",
            NTFY_AUTH_DEFAULT_ACCESS="deny-all",
        ) as (cid, push_url),
    ):
        root = Path(work)
        docker(
            "exec",
            "-e",
            "NTFY_PASSWORD",
            cid,
            "ntfy",
            "user",
            "add",
            "--role=admin",
            "localtest",
            NTFY_PASSWORD=secrets.token_hex(16),
        )
        token = re.search(
            r"tk_[A-Za-z0-9]+", docker("exec", cid, "ntfy", "token", "add", "localtest")
        )[0]
        os.environ.update(
            HLY_MINIO_URL=store_url,
            HLY_MINIO_ACCESS_KEY="testuser",
            HLY_MINIO_SECRET_KEY=password,
            HLY_MINIO_BUCKET="private-test",
        )
        storage = Storage.from_env(root)
        storage.client.make_bucket(storage.bucket)
        ntfy = Ntfy(push_url, token, {"student": "hly-" + secrets.token_hex(12)})
        exercise(root, storage, ntfy)
