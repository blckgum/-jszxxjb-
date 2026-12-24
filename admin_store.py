"""Provision backend administrators from the host console only."""

import argparse
import getpass
import re
from contextlib import closing
from pathlib import Path

from db import connect, init, password_hash, write


def register(db, username, name, encoded=None, *, activate=False):
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]{2,39}", username):
        raise ValueError("账号须为 3 至 40 位字母、数字、点、短横线或下划线")
    if not name.strip() or len(name) > 40 or not name.isprintable():
        raise ValueError("请填写有效显示名")
    if encoded is not None and not re.fullmatch(r"[0-9a-f]{32}:[0-9a-f]{128}", encoded):
        raise ValueError("密码存储格式错误")
    with write(db):
        user = db.execute(
            "SELECT id,role,active FROM users WHERE username=?", (username,)
        ).fetchone()
        if activate:
            if not user or user["role"] != "admin" or user["active"] or not encoded:
                raise ValueError("只能启用尚未设置密码的预留管理员")
            changed = db.execute(
                """UPDATE vault.admins SET verifier=?
                WHERE username=? AND verifier IS NULL""",
                (encoded, username),
            )
            if not changed.rowcount:
                raise ValueError("不是预留账号，未修改密码")
            db.execute(
                "UPDATE users SET active=1,must_change=0 WHERE id=?", (user["id"],)
            )
        else:
            if (
                user
                or db.execute(
                    "SELECT 1 FROM vault.admins WHERE username=?", (username,)
                ).fetchone()
            ):
                raise ValueError("账号已存在，未覆盖")
            db.execute(
                "INSERT INTO vault.admins(username,verifier) VALUES(?,?)",
                (username, encoded),
            )
            db.execute(
                """INSERT INTO users(username,name,role,active,must_change,password)
                VALUES(?,?,'admin',?,0,'')""",
                (username, name, int(encoded is not None)),
            )


def prompt():
    password = getpass.getpass("管理员密码（12–128 位） ")
    if not 12 <= len(password.strip()) <= 128 or password != getpass.getpass(
        "确认密码 "
    ):
        raise ValueError("密码长度不符或两次输入不一致")
    return password_hash(password)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="在服务器本地创建、预留或启用管理员")
    parser.add_argument("action", choices=("add", "reserve", "activate"))
    parser.add_argument("username")
    parser.add_argument("--name", default="管理员")
    args = parser.parse_args()
    root = Path(__file__).resolve().parent / "data"
    init(root)
    try:
        with closing(connect(root)) as db:
            register(
                db,
                args.username,
                args.name,
                None if args.action == "reserve" else prompt(),
                activate=args.action == "activate",
            )
    except ValueError as err:
        parser.error(str(err))
    print(
        "已预留，未设置密码且不可登录。"
        if args.action == "reserve"
        else "管理员已启用。"
    )
