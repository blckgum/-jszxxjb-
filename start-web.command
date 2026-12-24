#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ -x .venv/bin/python ] && .venv/bin/python -c "import sys" >/dev/null 2>&1; then
  :
else
  PY=""
  for c in python3.12 python3.13 python3.14 python3 python; do
    if command -v "$c" >/dev/null 2>&1 &&
      "$c" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)' >/dev/null 2>&1; then
      PY="$c"
      break
    fi
  done
  if [ -z "$PY" ]; then
    echo "[红柳云] 未找到 Python 3.12 或更高版本，请先安装 Python 3.12+。" >&2
    exit 1
  fi
  rm -rf .venv
  "$PY" -m venv .venv
fi
.venv/bin/python -m pip install --disable-pip-version-check -r requirements.txt
mode=--demo
if [ -f data/school.sqlite3 ]; then mode=--local; fi
exec .venv/bin/python main.py "$mode" --open-browser
