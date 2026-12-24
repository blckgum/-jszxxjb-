"""Allow a small fixed set of browser-renderable formats, never use client filenames."""

import io
import logging
import secrets
import warnings

from fastapi import APIRouter, HTTPException, Request
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from accounts import DB, Publisher, User
from db import check, now, write
from video import MAX_VIDEO, prepare_video

router = APIRouter(prefix="/api")
DOCUMENTS = {"application/pdf", "text/plain", "text/csv"}
MAX_IMAGE = 10 * 1024 * 1024


def mp4_container(data):
    # Basic ISO BMFF framing check, not a codec or malware scan.
    if (
        len(data) < 12
        or data[4:8] != b"ftyp"
        or data[8:12]
        not in (
            b"isom",
            b"iso2",
            b"mp41",
            b"mp42",
            b"avc1",
            b"M4V ",
        )
    ):
        return False
    pos, boxes = 0, set()
    while pos + 8 <= len(data):
        n = int.from_bytes(data[pos : pos + 4], "big")
        tag = data[pos + 4 : pos + 8]
        header = 8
        if n == 1:
            if pos + 16 > len(data):
                return False
            n = int.from_bytes(data[pos + 8 : pos + 16], "big")
            header = 16
        elif n == 0:
            n = len(data) - pos
        if n < header or pos + n > len(data):
            return False
        boxes.add(bytes(tag))
        pos += n
    return pos == len(data) and {b"ftyp", b"mdat", b"moov"} <= boxes


def sanitize(data, mime, root):
    if mime == "video/mp4":
        check(mp4_container(data), "请上传标准 MP4 文件", 422)
        return prepare_video(data, root)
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
            return out.getvalue(), None
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
    ):
        check(False, "请上传有效的 JPG、PNG 或 WebP 图片", 422)


@router.post("/media", status_code=201)
async def upload(request: Request, me: Publisher, db: DB):
    mime = (request.headers.get("content-type") or "").split(";", 1)[0].strip().lower()
    check(
        mime in DOCUMENTS
        or mime in ("image/jpeg", "image/png", "image/webp", "video/mp4"),
        "不支持的格式",
        415,
    )
    limit = MAX_VIDEO if mime == "video/mp4" else MAX_IMAGE
    check(int(request.headers["content-length"]) <= limit, "文件过大", 413)
    data = bytearray()
    async for chunk in request.stream():
        check(len(data) + len(chunk) <= limit, "文件过大", 413)
        data.extend(chunk)
    return await run_in_threadpool(store_upload, request.app.state, me, db, data, mime)


def check_quota(db, uid):
    count = db.execute(
        "SELECT count(*) FROM media WHERE owner=? AND post IS NULL", (uid,)
    ).fetchone()[0]
    check(count < 30, "待发布附件过多，请清理后再试", 409)


def store_upload(state, me, db, data, mime):
    check_quota(db, me["id"])
    if mime in DOCUMENTS:
        if mime == "application/pdf":
            check(
                data.startswith(b"%PDF-") and data.rstrip().endswith(b"%%EOF"),
                "PDF 格式有误",
                422,
            )
        else:
            try:
                text = data.decode("utf-8-sig")
            except UnicodeDecodeError:
                check(False, "文本请使用 UTF-8 编码", 422)
            check(text.strip() and "\0" not in text, "无效文本", 422)
        content, poster, kind = bytes(data), None, mime
    else:
        content, poster = sanitize(data, mime, state.root)
        kind = "video/mp4" if poster else "image/jpeg"
    ident = secrets.token_hex(16)
    storage = state.storage
    try:
        storage.put(ident, content, kind)
        if poster:
            storage.put(ident + ".jpg", poster, "image/jpeg")
        with write(db):
            check_quota(db, me["id"])
            db.execute(
                "INSERT INTO media(id,owner,type,created,backend,poster) VALUES(?,?,?,?,?,?)",
                (ident, me["id"], kind, now(), storage.default, int(bool(poster))),
            )
    except BaseException:
        db.execute(
            "INSERT OR IGNORE INTO media_cleanup VALUES(?,?,?)",
            (ident, storage.default, int(bool(poster))),
        )
        cleanup(db, storage, ident)
        raise
    return {"id": ident, "type": kind}


def cleanup(db, storage, ident):
    row = db.execute("SELECT * FROM media_cleanup WHERE id=?", (ident,)).fetchone()
    if row:
        try:
            storage.delete(row["backend"], ident, row["poster"])
        except (OSError, HTTPException):
            logging.warning("清理附件失败，下次启动时重试")
        else:
            db.execute("DELETE FROM media_cleanup WHERE id=?", (ident,))


@router.delete("/media/{ident}")
def discard(ident: str, request: Request, me: Publisher, db: DB):
    with write(db):
        row = db.execute(
            "DELETE FROM media WHERE id=? AND owner=? AND post IS NULL AND id NOT IN (SELECT media FROM scheduled_media) RETURNING id,backend,poster",
            (ident, me["id"]),
        ).fetchone()
        check(row, "未找到可删除的附件", 404)
        db.execute("INSERT INTO media_cleanup VALUES(?,?,?)", tuple(row))
    cleanup(db, request.app.state.storage, ident)
    return {"ok": True}


def visible(db, me, ident):
    row = db.execute(
        """SELECT id,type,backend,poster FROM media m WHERE id=? AND
        (owner=? OR (post IS NOT NULL AND ?) OR EXISTS(
            SELECT 1 FROM recipients r JOIN posts p ON p.id=r.post
            WHERE r.uid=? AND r.post=m.post AND p.review_status='approved' AND p.deleted=0))""",
        (ident, me["id"], me["perms"]["moderate"], me["id"]),
    ).fetchone()
    check(row, "附件不存在", 404)
    return row


@router.get("/media/{ident}")
def download(ident: str, request: Request, me: User, db: DB):
    row = visible(db, me, ident)
    return request.app.state.storage.response(row, request.headers.get("range"))


@router.get("/media/{ident}/poster")
def poster(ident: str, request: Request, me: User, db: DB):
    row = visible(db, me, ident)
    check(row["poster"], "封面不存在", 404)
    return request.app.state.storage.response(
        row, request.headers.get("range"), poster=True
    )


def prune(db, storage):
    with write(db):
        old = db.execute(
            "DELETE FROM media WHERE post IS NULL AND created<? AND id NOT IN (SELECT media FROM scheduled_media) RETURNING id,backend,poster",
            (now() - 86400,),
        ).fetchall()
        db.executemany("INSERT INTO media_cleanup VALUES(?,?,?)", old)
    for row in db.execute("SELECT id FROM media_cleanup").fetchall():
        cleanup(db, storage, row[0])
