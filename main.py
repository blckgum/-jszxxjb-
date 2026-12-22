import argparse
import getpass
from pathlib import Path

import uvicorn
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

import accounts
import media
import publishing
from db import connect, init, password_hash

BASE = Path(__file__).resolve().parent
WEB = BASE / "web"


def create_app(root, demo=False, secure=True):
    root = Path(root)
    init(root)
    db = connect(root)
    try:
        media.prune(db, root)
        if demo:
            from sample import seed

            seed(db)
    finally:
        db.close()
    app = FastAPI(title="红柳云", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.root = root
    app.state.secure = secure

    @app.exception_handler(RequestValidationError)
    async def validation_error(request, exc):
        error = exc.errors()[0]
        msg = (
            error["msg"].removeprefix("Value error, ")
            if error["type"] == "value_error"
            else "输入格式或长度有误"
        )
        return JSONResponse({"detail": msg}, 422)

    @app.middleware("http")
    async def protect(request: Request, call_next):
        if request.method not in ("GET", "HEAD", "OPTIONS"):
            if (
                request.headers.get("x-hly") != "1"
                or request.headers.get("sec-fetch-site") == "cross-site"
            ):
                return JSONResponse({"detail": "请从本站提交"}, 403)
            size = request.headers.get("content-length", "0")
            upload = request.url.path == "/api/media"
            if (
                not size.isdecimal()
                or len(size) > 9
                or int(size) > (media.MAX_VIDEO if upload else 1024 * 1024)
            ):
                return JSONResponse({"detail": "请求过大"}, 413)
            if request.method == "POST" and (
                "content-length" not in request.headers
                or "transfer-encoding" in request.headers
            ):
                return JSONResponse({"detail": "缺少文件长度"}, 411)
        res = await call_next(request)
        res.headers["X-Content-Type-Options"] = "nosniff"
        res.headers["Referrer-Policy"] = "no-referrer"
        res.headers["Content-Security-Policy"] = (
            "default-src 'self'; object-src 'none'; base-uri 'none'; "
            "form-action 'self'; frame-ancestors 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"
        )
        res.headers["Cache-Control"] = (
            "private, no-store" if request.url.path.startswith("/api/") else "no-cache"
        )
        return res

    app.include_router(accounts.router)
    app.include_router(publishing.router)
    app.include_router(media.router)

    @app.get("/api/config")
    def config():
        return {"demo": demo}

    @app.get("/")
    def index():
        return FileResponse(WEB / "index.html")

    @app.get("/phone")
    def phone():
        return FileResponse(WEB / "phone.html")

    app.mount("/static", StaticFiles(directory=WEB), name="static")
    return app


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--demo", action="store_true")
    parser.add_argument("--init-admin", action="store_true")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3000)
    args = parser.parse_args()
    root = BASE / ("demo-data" if args.demo else "data")
    if args.init_admin:
        if args.demo:
            parser.error("演示模式不支持初始化管理员")
        init(root)
        db = connect(root)
        try:
            if db.execute("SELECT 1 FROM users WHERE role='admin'").fetchone():
                parser.error("管理员已存在")
            pwd = getpass.getpass("设置 admin 密码（12–128 位） ")
            if not 12 <= len(pwd.strip()) <= 128 or pwd != getpass.getpass("确认密码 "):
                parser.error("长度不足或两次密码不一致")
            db.execute(
                "INSERT INTO users(username,name,role,password) VALUES('admin','管理员','admin',?)",
                (password_hash(pwd),),
            )
        finally:
            db.close()
    else:
        uvicorn.run(
            create_app(root, args.demo, secure=not args.demo),
            host=args.host,
            port=args.port,
            proxy_headers=False,
            access_log=False,
        )
