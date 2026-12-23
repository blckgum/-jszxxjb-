"""Private attachment storage. Only the application serves content to a browser."""

import io
import os
import re
from contextlib import contextmanager
from urllib.parse import urlsplit

from fastapi import HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from starlette.background import BackgroundTask

from db import check


def service_url(value):
    # Only administrators configure endpoints. Never derive them from a request.
    url = urlsplit(value)
    loopback = url.hostname in {"127.0.0.1", "::1", "localhost"}
    if (
        not url.hostname
        or url.username is not None
        or url.path not in ("", "/")
        or url.query
        or url.fragment
        or not (url.scheme == "https" or (url.scheme == "http" and loopback))
    ):
        raise ValueError(
            "服务地址需要 HTTPS 且不能含账号、路径或参数，仅本机测试允许 HTTP"
        )
    return url


def configured(names):
    values = [os.getenv("HLY_" + name, "").strip() for name in names]
    if any(values) and not all(values):
        raise ValueError("请完整配置 " + "、".join("HLY_" + n for n in names))
    return values if all(values) else None


def byte_range(header, size):
    """Support the single closed, open-ended and suffix ranges used by WebView."""
    if not header:
        return 0, size
    match = re.fullmatch(r"bytes=(\d{0,18})-(\d{0,18})", header, re.ASCII)
    if match:
        left, right = match.groups()
        if left:
            start = int(left)
            end = min(size, int(right) + 1) if right else size
            if start < end:
                return start, end - start
        elif right and int(right):
            length = min(int(right), size)
            return size - length, length
    raise HTTPException(
        416, "请求范围无效", headers={"Content-Range": f"bytes */{size}"}
    )


class Storage:
    def __init__(self, root, client=None, bucket=None):
        self.directory = root / "media"
        self.client = client
        self.bucket = bucket
        self.default = "minio" if client is not None else "local"

    @classmethod
    def from_env(cls, root):
        cfg = configured(
            ["MINIO_URL", "MINIO_BUCKET", "MINIO_ACCESS_KEY", "MINIO_SECRET_KEY"]
        )
        if not cfg:
            return cls(root)
        import urllib3
        from minio import Minio

        endpoint, bucket, access, secret = cfg
        url = service_url(endpoint)
        client = Minio(
            url.netloc,
            access_key=access,
            secret_key=secret,
            secure=url.scheme == "https",
            region=os.getenv("HLY_MINIO_REGION", "us-east-1"),
            http_client=urllib3.PoolManager(
                timeout=urllib3.Timeout(connect=3, read=30),
                retries=urllib3.Retry(total=2, redirect=0, backoff_factor=0.2),
                cert_reqs="CERT_REQUIRED",
            ),
        )
        return cls(root, client, bucket)

    @contextmanager
    def remote(self):
        check(self.client is not None, "此附件需要连接已配置的对象存储", 503)
        from minio.error import MinioException, S3Error
        from urllib3.exceptions import HTTPError

        try:
            yield self.client
        except S3Error as exc:
            if exc.code in ("NoSuchKey", "NoSuchObject"):
                raise HTTPException(404, "附件不存在") from exc
            raise HTTPException(503, "对象存储访问失败") from exc
        except (MinioException, HTTPError, OSError) as exc:
            raise HTTPException(503, "对象存储暂不可用") from exc

    def put(self, key, content, mime):
        if self.default == "local":
            (self.directory / key).write_bytes(content)
        else:
            with self.remote() as client:
                client.put_object(
                    self.bucket,
                    key,
                    io.BytesIO(content),
                    len(content),
                    content_type=mime,
                )

    def delete(self, backend, key, poster):
        keys = (key, key + ".jpg") if poster else (key,)
        for item in keys:
            if backend == "local":
                (self.directory / item).unlink(missing_ok=True)
            else:
                with self.remote() as client:
                    client.remove_object(self.bucket, item)

    def response(self, row, header, poster=False):
        key = row["id"] + (".jpg" if poster else "")
        mime = "image/jpeg" if poster else row["type"]
        if row["backend"] == "local":
            path = self.directory / key
            check(path.is_file(), "附件不存在", 404)
            return FileResponse(path, media_type=mime)
        with self.remote() as client:
            size = client.stat_object(self.bucket, key).size
            start, length = byte_range(header, size)
            stream = client.get_object(self.bucket, key, offset=start, length=length)
        headers = {"Content-Length": str(length), "Accept-Ranges": "bytes"}
        if header:
            headers["Content-Range"] = f"bytes {start}-{start + length - 1}/{size}"

        def close():
            stream.close()
            stream.release_conn()

        return StreamingResponse(
            stream.stream(64 * 1024),
            status_code=206 if header else 200,
            headers=headers,
            media_type=mime,
            background=BackgroundTask(close),
        )
