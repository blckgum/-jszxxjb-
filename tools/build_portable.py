"""构建 Windows 免安装便携包。

产物：dist/红柳云-便携版-v{版本}.zip
内部包含：runtime\\python.exe（Python 3.12 embeddable）、预装依赖、源码与前端资源。
老师电脑无需安装 Python，解压后双击 start-web.cmd 即可运行。

在项目根目录用任意 Python 3.12+（建议项目 .venv 的 python）执行：
    python tools/build_portable.py
需要联网下载 embeddable Python 和 requirements.txt 中的依赖。
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
PY_VERSION = "3.12.10"
EMBED_NAME = f"python-{PY_VERSION}-embed-amd64.zip"
EMBED_URL = f"https://www.python.org/ftp/python/{PY_VERSION}/{EMBED_NAME}"

TOP_FILES = [
    "start-web.cmd",
    "tools/install-runtime.ps1",
    "start-web.command",
    "requirements.txt",
    "README.md",
    "PACKAGING.md",
    "INTEGRATION.md",
    "FRONTEND.md",
    "DEPLOYMENT.md",
    "CHANGELOG.md",
    "WORKLOG.md",
    "HANDOFF_REPORT.md",
]
TOP_DIRS = ["web", "assets", "deploy"]


def project_version() -> str:
    text = (BASE / "main.py").read_text(encoding="utf-8")
    match = re.search(r'version="([^"]+)"', text)
    if not match:
        raise SystemExit("无法从 main.py 读取版本号")
    return match.group(1)


def clean_env() -> dict[str, str]:
    """模拟没有安装 Python 的电脑：去掉 Python 相关环境变量。"""
    return {k: v for k, v in os.environ.items() if not k.upper().startswith("PYTHON")}


def build_runtime(cache_dir: Path) -> Path:
    runtime = BASE / "runtime"
    if runtime.exists():
        shutil.rmtree(runtime)
    runtime.mkdir()

    cache_dir.mkdir(parents=True, exist_ok=True)
    embed_zip = cache_dir / EMBED_NAME
    if not embed_zip.exists():
        print(f"下载 {EMBED_URL} ...")
        urllib.request.urlretrieve(EMBED_URL, embed_zip)
    print(f"解压 {embed_zip.name} -> runtime/")
    with zipfile.ZipFile(embed_zip) as zf:
        zf.extractall(runtime)

    pth = runtime / f"python{PY_VERSION.replace('.', '')[:3]}._pth"
    # python312._pth（例如 3.12.10 -> python312._pth）
    if not pth.exists():
        candidates = sorted(runtime.glob("python*._pth"))
        if not candidates:
            raise SystemExit("找不到 embeddable Python 的 ._pth 文件")
        pth = candidates[0]
    # 嵌入式 Python 启用 ._pth 后不会自动把脚本目录加入 sys.path；
    # runtime 位于项目根目录下，因此用 .. 指向项目根目录，main.py 才能导入同目录模块。
    pth.write_text(
        "python312.zip\n.\n..\nLib\\site-packages\nimport site\n",
        encoding="utf-8",
    )

    print("安装依赖到 runtime/Lib/site-packages ...")
    subprocess.check_call(
        [
            sys.executable,
            "-m",
            "pip",
            "install",
            "--disable-pip-version-check",
            "--no-compile",
            "--only-binary=:all:",
            "--python-version",
            "3.12",
            "--platform",
            "win_amd64",
            "--implementation",
            "cp",
            "--abi",
            "cp312",
            "--target",
            str(runtime / "Lib" / "site-packages"),
            "-r",
            str(BASE / "requirements.txt"),
        ]
    )

    # 清理可能的编译缓存
    for cache in runtime.rglob("__pycache__"):
        shutil.rmtree(cache, ignore_errors=True)
    for pyc in runtime.rglob("*.pyc"):
        pyc.unlink(missing_ok=True)

    print("校验 runtime ...")
    subprocess.check_call(
        [
            str(runtime / "python.exe"),
            "-B",
            "-c",
            "import fastapi, pydantic, uvicorn, PIL, websockets, httpx, minio, "
            "apscheduler, openpyxl, defusedxml, sqlite3; print('portable runtime OK')",
        ],
        cwd=str(BASE),
        env=clean_env(),
    )
    return runtime


def iter_sources(runtime: Path):
    """按白名单列出要打包的文件/目录。"""
    for name in sorted(p.name for p in BASE.glob("*.py")):
        if name == "build_portable.py":
            continue
        yield BASE / name
    for name in TOP_FILES:
        path = BASE / name
        if path.exists():
            yield path
    for name in TOP_DIRS:
        yield BASE / name
    yield runtime


def write_runtime_zip(zip_path: Path, runtime: Path) -> None:
    """仅打包 runtime 目录内容（zip 根部即 python.exe），供 start-web.cmd 首次运行下载。"""
    if zip_path.exists():
        zip_path.unlink()
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(runtime.rglob("*")):
            if path.is_dir() or "__pycache__" in path.parts or path.suffix == ".pyc":
                continue
            zf.write(path, path.relative_to(runtime))


def write_zip(zip_path: Path, runtime: Path, root_name: str) -> None:
    if zip_path.exists():
        zip_path.unlink()
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for src in iter_sources(runtime):
            if src.is_dir():
                for path in sorted(src.rglob("*")):
                    if path.is_dir() or {"__pycache__", "node_modules"} & set(path.parts) or path.suffix == ".pyc":
                        continue
                    zf.write(path, str(Path(root_name) / src.relative_to(BASE) / path.relative_to(src)))
            else:
                zf.write(src, str(Path(root_name) / src.relative_to(BASE)))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-runtime", action="store_true", help="复用已存在的 runtime/，只重新打包")
    args = parser.parse_args()

    if args.skip_runtime:
        runtime = BASE / "runtime"
        if not (runtime / "python.exe").exists():
            raise SystemExit("runtime/python.exe 不存在，不能使用 --skip-runtime")
    else:
        runtime = build_runtime(BASE / ".tmp" / "portable")

    version = project_version()
    zip_path = BASE / "dist" / f"红柳云-便携版-v{version}.zip"
    write_zip(zip_path, runtime, f"红柳云-便携版-v{version}")
    size_mb = zip_path.stat().st_size / 1024 / 1024
    print(f"完成：{zip_path}（{size_mb:.1f} MiB）")

    runtime_zip = BASE / "dist" / "红柳云-runtime-win64-py312.zip"
    write_runtime_zip(runtime_zip, runtime)
    rsize_mb = runtime_zip.stat().st_size / 1024 / 1024
    print(f"完成：{runtime_zip}（{rsize_mb:.1f} MiB，供首次运行自动下载）")


if __name__ == "__main__":
    main()
