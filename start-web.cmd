@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "mode=--demo"
if exist "data\school.sqlite3" set "mode=--local"

rem 1) 已有免安装便携运行环境
if exist "runtime\python.exe" goto run_runtime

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
if not defined PY goto no_python

rem 3) 用本机 Python 创建虚拟环境并安装依赖（首次需要联网）
if not "%PY%"==".venv\Scripts\python.exe" (
  if exist ".venv" rmdir /s /q ".venv"
  %PY% -m venv .venv || goto failed
)
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt || goto failed
".venv\Scripts\python.exe" main.py %mode% --open-browser || goto failed
exit /b 0

:run_runtime
"runtime\python.exe" -B main.py %mode% --open-browser
exit /b %errorlevel%

:no_python
echo [红柳云] 未检测到 Python 环境，正在自动下载便携运行时...
echo 首次运行需要联网（约 25-30 MB），之后无需再下载。
if not defined HLY_RUNTIME_URL set "HLY_RUNTIME_URL=https://github.com/blckgum/-jszxxjb-/releases/download/v1.4-portable/Hongliuyun-Runtime-win64-py312.zip"
if exist "runtime" rmdir /s /q "runtime"
if exist "runtime-download.zip" del /q "runtime-download.zip"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; try { Invoke-WebRequest -Uri '%HLY_RUNTIME_URL%' -OutFile 'runtime-download.zip' -UseBasicParsing; Add-Type -AssemblyName System.IO.Compression.FileSystem; $zip = Join-Path (Get-Location) 'runtime-download.zip'; $dst = Join-Path (Get-Location) 'runtime'; [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $dst) } catch { Write-Host $_.Exception.Message; exit 1 }"
if not exist "runtime\python.exe" goto runtime_failed
if exist "runtime-download.zip" del /q "runtime-download.zip"
"runtime\python.exe" -B main.py %mode% --open-browser
exit /b %errorlevel%

:runtime_failed
if exist "runtime-download.zip" del /q "runtime-download.zip"
echo [红柳云] 运行时下载或解压失败，请检查网络后重试。
echo 也可以从 GitHub Release 下载完整便携包（解压即用），或安装 Python 3.12 及以上版本。
pause
exit /b 1

:failed
echo [红柳云] 启动失败：请检查 Python 版本、首次依赖下载（需要联网）以及 data 目录写入权限。
pause
exit /b 1
