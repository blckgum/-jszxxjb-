@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "mode=--demo"
if exist "data\school.sqlite3" set "mode=--local"

rem 1) 免安装便携运行环境（若存在）
if exist "runtime\python.exe" (
  "runtime\python.exe" -B main.py %mode% --open-browser
  exit /b %errorlevel%
)

rem 2) 选择一个可用的 Python 3.12+（不强制 3.12，避免 py -3.12 找不到运行时）
set "PY="
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" -c "import sys" >nul 2>nul && set "PY=.venv\Scripts\python.exe"
)
if not defined PY (
  for %%V in (3.12 3.13 3.14 3) do (
    if not defined PY (
      py -%%V -c "import sys; sys.exit(0 if sys.version_info >= (3, 12) else 1)" >nul 2>nul
      if not errorlevel 1 set "PY=py -%%V"
    )
  )
)
if not defined PY (
  python -c "import sys; sys.exit(0 if sys.version_info >= (3, 12) else 1)" >nul 2>nul
  if not errorlevel 1 set "PY=python"
)
if not defined PY (
  echo [红柳云] 未找到 Python 3.12 或更高版本。
  echo 请安装 Python 3.12 及以上版本（安装时勾选 Add to PATH），
  echo 或解压内置 runtime\python.exe 的免安装便携包。
  pause
  exit /b 1
)

rem 3) 创建虚拟环境并安装依赖（首次需要联网；之后有缓存会很快）
if not "%PY%"==".venv\Scripts\python.exe" (
  if exist ".venv" rmdir /s /q ".venv"
  %PY% -m venv .venv || goto failed
)
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt || goto failed
".venv\Scripts\python.exe" main.py %mode% --open-browser || goto failed
exit /b 0

:failed
echo [红柳云] 启动失败：请检查 Python 版本、首次依赖下载（需要联网）以及 data 目录写入权限。
pause
exit /b 1
