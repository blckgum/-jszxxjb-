#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ]; then
  if command -v python3.12 >/dev/null; then
    python3.12 -m venv .venv
  else
    python3 -m venv .venv
  fi
fi
.venv/bin/python -m pip install --disable-pip-version-check -r requirements.txt
mode=--demo
if [ -f data/school.sqlite3 ]; then mode=--local; fi
exec .venv/bin/python main.py "$mode" --open-browser
