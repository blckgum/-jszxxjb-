"""Import or update school CSV files through the same authenticated API as the web client."""

import argparse
import csv
import getpass
import os
from pathlib import Path

import httpx

from storage import service_url


def post(client, route, payload):
    response = client.post("/api/" + route, json=payload, headers={"X-HLY": "1"})
    if not response.is_success:
        try:
            message = response.json()["detail"]
        except (ValueError, KeyError, TypeError):
            message = "请检查服务器配置"
        raise ValueError(f"请求失败（HTTP {response.status_code}）{message}")
    return response.json()


def process(client, username, password, source, output=None):
    text = source.read_text(encoding="utf-8-sig")
    user = post(client, "login", {"username": username, "password": password})
    try:
        if user["must_change"]:
            raise ValueError("请先在网页中修改初始密码")
        if not user["manager"]:
            raise ValueError("需要账号管理权限")
        if output is None:
            return post(client, "accounts/profiles", {"csv": text})["total"]
        # Reserve a never-overwritten file before issuing any temporary passwords.
        with open(
            output, "x", newline="", encoding="utf-8-sig", opener=private_file
        ) as out:
            rows = post(client, "accounts/import", {"csv": text})
            writer = csv.writer(out)
            writer.writerow(("账号", "临时密码"))
            writer.writerows((row["username"], row["password"]) for row in rows)
            return len(rows)
    finally:
        try:
            post(client, "logout", {})
        except (httpx.HTTPError, ValueError):
            print("会话注销未确认，请检查连接。")


def private_file(path, flags):
    return os.open(path, flags, 0o600)


def main():
    parser = argparse.ArgumentParser(
        description="红柳云 CSV 账号管理。请使用校内 HTTPS 站点。"
    )
    parser.add_argument(
        "site", help="校内 HTTPS 根地址，演示可用 http://127.0.0.1:3000"
    )
    parser.add_argument("username")
    parser.add_argument("csv", type=Path)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument(
        "--import-to", type=Path, help="新建账号，将临时密码写入指定的新文件"
    )
    mode.add_argument(
        "--profiles", action="store_true", help="按八列模板更新已有姓名、头像和职务"
    )
    args = parser.parse_args()
    try:
        url = service_url(args.site)
        with httpx.Client(
            base_url=url.geturl(), timeout=180, follow_redirects=False
        ) as client:
            total = process(
                client,
                args.username,
                getpass.getpass("管理账号密码 "),
                args.csv,
                args.import_to,
            )
        print(f"处理完成，共 {total} 人。")
    except (ValueError, OSError, httpx.HTTPError) as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    main()
