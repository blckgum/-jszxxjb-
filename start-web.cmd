@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "mode=--demo"
if exist "data\school.sqlite3" set "mode=--local"

rem 1) 已有免安装便携运行环境
if exist "runtime\python.exe" goto run_runtime
if exist "runtime.zip" goto install_runtime

rem 2) 查找本机可用的 Python 3.12+（不强制 3.12，避免 py -3.12 找不到运行时）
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
if not defined PY goto install_runtime

rem 3) 用本机 Python 创建虚拟环境并安装依赖（首次需要联网）
if not "%PY%"==".venv\Scripts\python.exe" (
  %PY% -m venv .venv || goto failed
)
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt || goto failed
".venv\Scripts\python.exe" -X utf8 main.py %mode% --open-browser || goto failed
exit /b 0

:run_runtime
"runtime\python.exe" -X utf8 -B main.py %mode% --open-browser
exit /b %errorlevel%

:install_runtime
if exist "runtime.zip" (
  echo [红柳云] 正在校验并解压本地 runtime.zip ...
) else (
  echo [红柳云] 首次下载并校验便携运行时，约 24 MiB ...
)
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0tools\install-runtime.ps1"
if errorlevel 1 goto runtime_failed
if exist "runtime\python.exe" goto run_runtime

:runtime_failed
echo [红柳云] 安装失败。请检查网络、压缩包和目录写入权限，或改用完整便携包。
echo 如果 runtime 目录不完整，请先将其重命名再重试。
pause
exit /b 1

:failed
echo [红柳云] 启动失败：请检查 Python 版本、首次依赖下载（需要联网）以及 data 目录写入权限。
pause
exit /b 1
