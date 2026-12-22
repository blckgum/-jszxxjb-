"""Allow a small fixed set of browser-renderable formats, never use client filenames."""

import io
import secrets
import warnings
from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from accounts import Staff, User, DB
from db import check, now, write

router = APIRouter(prefix="/api")
MAX_VIDEO = 50 * 1024 * 1024
MAX_IMAGE = 10 * 1024 * 1024


def mp4_container(data):
    # Basic ISO BMFF framing check, not a codec or malware scan.
    pos, boxes = 0, set()
    if data[4:8] != b"ftyp" or data[8:12] not in (
        b"isom",
        b"iso2",
        b"mp41",
        b"mp42",
        b"avc1",
        b"M4V ",
    ):
        return False
    while pos + 8 <= len(data):
        n = int.from_bytes(data[pos : pos + 4], "big")
        tag = data[pos + 4 : pos + 8]
        if n < 8 or pos + n > len(data):
            return False
        boxes.add(tag)
        pos += n
    return pos == len(data) and {b"ftyp", b"mdat", b"moov"} <= boxes


def sanitize(data, mime):
    if mime == "video/mp4":
        check(mp4_container(data), "请上传标准 MP4 文件", 422)
        return data, mime
    try:
        with (
            warnings.catch_warnings(),
            Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image,
        ):
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            check(image.width * image.height <= 20000000, "图片像素过大", 413)
            clean = ImageOps.exif_transpose(image)
            clean.thumbnail((2200, 2200))
            clean = clean.convert("RGB")
            out = io.BytesIO()
            clean.save(out, "JPEG", quality=88)
            return out.getvalue(), "image/jpeg"
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
    ):
        check(False, "请上传有效的 JPG、PNG 或 WebP 图片", 422)


@router.post("/media", status_code=201)
async def upload(request: Request, me: Staff, db: DB):
    mime = (request.headers.get("content-type") or "").split(";", 1)[0].strip().lower()
    check(
        mime in ("image/jpeg", "image/png", "image/webp", "video/mp4"),
        "不支持的格式",
        415,
    )
    limit = MAX_VIDEO if mime == "video/mp4" else MAX_IMAGE
    check(int(request.headers["content-length"]) <= limit, "文件过大", 413)
    data = bytearray()
    async for chunk in request.stream():
        check(len(data) + len(chunk) <= limit, "文件过大", 413)
        data.extend(chunk)
    content, kind = await run_in_threadpool(sanitize, bytes(data), mime)
    ident = secrets.token_hex(16)
    path = request.app.state.root / "media" / ident
    try:
        await run_in_threadpool(path.write_bytes, content)
        with write(db):
            check(
                db.execute(
                    "SELECT count(*) FROM media WHERE owner=? AND post IS NULL",
                    (me["id"],),
                ).fetchone()[0]
                < 30,
                "待发布附件过多，请清理后再试",
                409,
            )
            db.execute(
                "INSERT INTO media VALUES(?,?,?,?,NULL)", (ident, me["id"], kind, now())
            )
    except BaseException:
        path.unlink(missing_ok=True)
        raise
    return {"id": ident, "type": kind}


@router.delete("/media/{ident}")
def discard(ident: str, request: Request, me: Staff, db: DB):
    deleted = db.execute(
        "DELETE FROM media WHERE id=? AND owner=? AND post IS NULL", (ident, me["id"])
    )
    check(deleted.rowcount, "未找到可删除的附件", 404)
    (request.app.state.root / "media" / ident).unlink(missing_ok=True)
    return {"ok": True}


@router.get("/media/{ident}")
def download(ident: str, request: Request, me: User, db: DB):
    row = db.execute(
        """SELECT type FROM media m WHERE id=? AND
        (owner=? OR EXISTS(SELECT 1 FROM recipients r WHERE r.uid=? AND r.post=m.post))""",
        (ident, me["id"], me["id"]),
    ).fetchone()
    check(row, "附件不存在", 404)
    return FileResponse(
        request.app.state.root / "media" / ident, media_type=row["type"]
    )


def prune(db, root: Path):
    with write(db):
        old = db.execute(
            "DELETE FROM media WHERE post IS NULL AND created<? RETURNING id",
            (now() - 86400,),
        ).fetchall()
        for row in old:
            (root / "media" / row[0]).unlink(missing_ok=True)
