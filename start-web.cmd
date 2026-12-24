@echo off
setlocal
cd /d "%~dp0"
set "mode=--demo"
if exist "data\school.sqlite3" set "mode=--local"
if exist "runtime\python.exe" (
  "runtime\python.exe" -B main.py %mode% --open-browser || goto failed
  exit /b 0
)
if exist ".venv\Scripts\python.exe" goto dependencies
where py >nul 2>&1
if not errorlevel 1 py -3.12 -m venv .venv
if not exist ".venv\Scripts\python.exe" python -m venv .venv
if not exist ".venv\Scripts\python.exe" goto failed
:dependencies
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt || goto failed
".venv\Scripts\python.exe" main.py %mode% --open-browser || goto failed
exit /b 0
:failed
echo Check Python 3.12, dependency downloads and database files.
pause
exit /b 1
