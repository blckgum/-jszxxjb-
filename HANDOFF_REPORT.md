# 红柳云整合 · 改动交接

- 日期：2026-12-24
- 版本：v1.4（Git 标签 `v1.4`；便携包发布/标签 `v1.4-portable`；分支 `release/v1.4`，基于 `feat/frontend-redesign`）
- 整合目录：`D:\Proj新疆学生智慧管理系统\红柳云-整合版`
- 基线：`D:\Proj新疆学生智慧管理系统\-jszxxjb--feat-frontend-redesign`（feat 分支快照，已包含 `main` 后端全部模块）。本地两个旧目录均为无 `.git` 的普通文件夹，本次未改动原目录。
- 远端仓库：`https://github.com/blckgum/-jszxxjb-`。本版已推送分支 `release/v1.4` 与标签 `v1.4`（基于 `feat/frontend-redesign`，保留远端原有历史）；便携包 zip 在 GitHub Release `v1.4-portable`（`https://github.com/blckgum/-jszxxjb-/releases/tag/v1.4-portable`），不写入 git 仓库。
- 背景：把前后端整理到一个本地文件夹；修复启动脚本的 Python 运行时报错；打通 Web 与后端；本地自测验收；评估在华为平板（擎云 C5e，HarmonyOS 3.0）上的最小前置条件；随后制作 Windows 免安装便携包，并加入“无环境时首次运行自动下载解压 runtime”。exe 安装包与 apk 仍只有方案。

## 1. 当前状态

- 整合版可直接运行：`http://127.0.0.1:3000` 当前有演示服务在后台运行（本会话 job `bash-9e1fc67093c54074`，`main.py --demo --host 127.0.0.1 --port 3000`），已生成 `demo-data/`。
- 演示账号：`student`、`teacher`、`admin`、`teacher2`，口令 `DemoOnly2026`。
- `.venv/` 为本机 Anaconda Python 3.14.7 创建，已装 `requirements.txt` 和 `requirements-test.txt`。
- 验收：unittest 42 项全过；桌面 E2E、移动视口 E2E 通过；定位天气、直连兜底、单入口与背景图均用 Edge 实测；便携包在无 Python 的干净 PATH 下启动成功，runtime 内接口测试 12 项通过；首次自动下载/解压 runtime 已实测。
- 目录结构：根目录是 FastAPI 后端（`main.py` 等），`web/` 是前端，`assets/`、`deploy/`、`tests/`、`tools/`（便携包构建脚本）及文档。启动：双击 `start-web.cmd`，或 `.venv\Scripts\python.exe main.py --demo --open-browser`；老师端直接使用 GitHub Release 的 `Hongliuyun-Portable-v1.4.zip` 解压后双击。
- 本地产物（被 `.gitignore` 忽略，不入库）：`dist/红柳云-便携版-v1.4.zip`（34.4 MiB）、`dist/红柳云-runtime-win64-py312.zip`（24.4 MiB）、`runtime/`（约 110 MB）、`.venv/`、`demo-data/`、`.tmp/`。

## 2. 图片 1 报错根因与修复

报错：

```
No suitable Python runtime found
Pass --list (-0) to see all detected environments on your machine
or set environment variable PYLAUNCHER_ALLOW_INSTALL to use winget
or open the Microsoft Store to the requested version.
```

根因：旧 `start-web.cmd` 固定执行 `py -3.12 -m venv .venv`，而本机 `py` 启动器只登记了 Python 3.13（`C:\Users\okini\Desktop\工具下载\Python\python.exe`），`python` 是 Anaconda 3.14.7，没有 3.12。

修复：
- `start-web.cmd`：优先 `runtime\python.exe`；已有可用 `.venv` 直接复用；否则依次探测 `py -3.12/3.13/3.14/3`、`python`（校验 `>=3.12`），有则安装依赖后以 `--open-browser` 启动；都没有时（可选方案）用 PowerShell 从 GitHub Release `v1.4-portable` 自动下载约 24 MiB 的 runtime zip、解压到 `runtime/` 后启动，下载失败给中文提示并暂停；下载地址可用 `HLY_RUNTIME_URL` 覆盖。
- `start-web.command`：同样校验/探测并重建 venv。
- 本机批处理探测实测选中 `py -3.13`。

## 3. 改动文件

修改：
- `main.py`（注册天气路由，CSP 放行 Open-Meteo）
- `weather.py`（新增，天气代理）
- `web/weather.js`（同源接口、定位、直连兜底）
- `web/app.js`（合并创建入口、天气位置文案）
- `web/mountains-light.png`、`web/mountains-dark.png`（换回 main 的灰色水墨山）
- `start-web.cmd`、`start-web.command`
- `tools/build_portable.py`（新增，便携包构建）
- `tests/phone.py`、`tests/desktop.py`、`tests/test_api.py`
- `tests/test_weather.py`（新增）、`tests/browser.py`（新增）
- `.gitignore`（追加 `.tmp/`、`dist/`）

文档：`README.md`、`FRONTEND.md`、`DEPLOYMENT.md`、`WORKLOG.md`、`CHANGELOG.md`、`INTEGRATION.md`、`PACKAGING.md`、本文件。

## 4. 改动明细

### 4.1 天气：同源代理 + 设备定位 + 直连兜底

- `weather.py`：`GET /api/weather`（公开，登录页可用），`Query` 参数 `lat`（-90..90）、`lon`（-180..180），只传一个返回 422“纬度和经度需同时提供”。
  - 常量：`UPSTREAM = "https://api.open-meteo.com/v1/forecast"`、`DEFAULT_LAT="30.74"`、`DEFAULT_LON="121.34"`、`DEFAULT_TTL=1800.0`、`DEFAULT_RETRY=60.0`、`DEFAULT_TIMEOUT=4.0`、`MAX_CACHE=32`。
  - `_cache_key(lat, lon)` 把坐标四舍五入到 2 位小数；`_caches` 按坐标存储，超过 32 个位置时淘汰最旧的；`reset_cache()` 清空。
  - `_upstream_url(lat=None, lon=None)` 用传入坐标，否则 `HLY_WEATHER_LAT`/`HLY_WEATHER_LON`（默认上海金山）；`fetch(lat=None, lon=None)` 用 `urllib.request`（UA `Hongliuyun/1.4`，超时 `HLY_WEATHER_TIMEOUT`），校验返回含 `current`、`daily`，只返回这两个字段。
  - `get_weather(lat=None, lon=None)`：成功缓存 `TTL`；失败冷却 `RETRY`；刷新失败有旧数据返回旧数据（stale），否则 `HTTPException(503, "天气服务暂不可用", headers={"Retry-After": ...})`。
  - 环境变量：`HLY_WEATHER_LAT`、`HLY_WEATHER_LON`、`HLY_WEATHER_TTL`、`HLY_WEATHER_RETRY`、`HLY_WEATHER_TIMEOUT`。
- `main.py`：`import weather`，`app.include_router(weather.router)`；CSP 改为 `"default-src 'self'; connect-src 'self' https://api.open-meteo.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"`。
- `web/weather.js`：
  - 缓存键 `hly_weather_v2`；`API_URL = '/api/weather'`；`DIRECT_URL = 'https://api.open-meteo.com/v1/forecast'`；默认坐标 `{lat:30.74, lon:121.34}`。
  - `geolocate()` 用 `navigator.geolocation.getCurrentPosition`（3 秒超时、3.5 秒总预算、`maximumAge` 10 分钟），失败返回 null。
  - `load()` 顺序：缓存 → 定位 → `/api/weather?lat=&lon=`（6 秒超时）→ 直连 Open-Meteo `directUrl(pos)` → 离线演示数据 `createFallbackData()`。
  - 返回数据附加 `location`：“当前位置”（定位成功）或“上海金山”（否），其余保持 `{current, daily}`。
  - 定位需要安全上下文（HTTPS 或 localhost）；拒绝或超时不会报错阻塞，直接回退默认位置。
- `web/app.js`：`getWeatherSummary` 增加 `place`；首页天气栏显示 `data.location` 为“当前位置”时写“当前位置”、默认写“金山”；一周天气弹窗标题 `${data?.location || "上海金山"} · 一周天气`。
- 实测：`/api/weather` 返回 200 与真实数据；Edge 授权定位为北京时显示 `-3°C 晴 -4°–1°`、弹窗“当前位置 · 一周天气”，无页面报错；拦截 `/api/weather` 并模拟 Open-Meteo 响应时页面显示 `-17°C`，直连 URL 带定位坐标。

### 4.2 合并“创建问卷”和“发布填报”的入口

- 背景：feat 改版曾移除单独的“创建问卷”入口（WORKLOG 18:00 条目），但后端 `kind="survey"`、`go:create/survey` 路由、手机演示页、`tests/phone.py` 仍依赖它；本次第一轮曾恢复该入口，后按用户要求合并为单一入口。
- `web/app.js`：
  - 首页快捷项只保留 `["form", "发布填报/问卷", "收集表、问卷与文件", "create/form", "form"]`，移除 `survey` 项。
  - 工具页 `controls` 只渲染 `btn("go:create/form", `${icon("plus")}发布填报/问卷`, "primary")`，移除 `go:create/survey` 按钮。
  - 新建表单时壳标题为“发布填报/问卷”；`composer` 仍使用 `kind="form"`。
  - 后端 `form`/`survey` 类型、旧问卷数据的查看/收件明细/统计、`create/survey` 路由保持兼容。
- `tests/phone.py`：把 `action("go:create/survey")` 改为 `action("go:create/form")`，其余问卷创建/提交/统计断言不变，测试通过。
- 实测：工具页只有 1 个“发布填报/问卷”按钮、0 个“创建问卷”。

### 4.3 恢复背景山颜色

- feat 的 `web/mountains-light.png`、`web/mountains-dark.png` 是酒红色版本；用 main 分支的两张灰色水墨图覆盖（`mountains-light.png` md5 `2770ae1856b34fc3638ec24b7c090249`，`mountains-dark.png` md5 `51e86db596b57c7a4839701ae18b288f`）。
- 其他主题（sayram/grassland/poplar/lavender）的背景图未动；`web/style.css` 默认主题 `--mountain-img` 仍指向 `/static/mountains-light.png`。

### 4.4 启动脚本

- `start-web.cmd`（CRLF、`chcp 65001 >nul`）：存在 `data\school.sqlite3` 用 `--local`，否则 `--demo`；`runtime\python.exe` 优先；复用通过 `-c "import sys"` 校验的 `.venv`；探测 `py -3.12`、`py -3.13`、`py -3.14`、`py -3`、`python`（版本 `>=3.12`）；找不到给中文提示；安装依赖后启动；失败提示并 `pause`。
- `start-web.command`（sh）：同等逻辑，探测 `python3.12/3.13/3.14/3/python`。

### 4.5 便携包与首次运行自动下载

- `tools/build_portable.py`：
  - 下载 Python 3.12.10 embeddable（`python-3.12.10-embed-amd64.zip`）解压到 `runtime/`；写 `python312._pth`：`python312.zip`、`.`、`..`、`Lib\site-packages`、`import site`。**`..` 不能少**：embeddable Python 启用 `._pth` 后不会自动把脚本目录加入 `sys.path`，否则启动报 `ModuleNotFoundError: No module named 'admin_store'`。
  - 用当前 Python 的 pip 交叉安装：`pip install --no-compile --only-binary=:all: --python-version 3.12 --platform win_amd64 --implementation cp --abi cp312 --target runtime/Lib/site-packages -r requirements.txt`；清理 `__pycache__`/`.pyc`；用 `runtime/python.exe` 校验导入 `fastapi/pydantic/uvicorn/PIL/websockets/httpx/minio/apscheduler/openpyxl/defusedxml/sqlite3`。
  - 打包白名单：根目录全部 `.py`、`start-web.cmd`、`start-web.command`、`requirements.txt`、`README/PACKAGING/INTEGRATION/FRONTEND/DEPLOYMENT/CHANGELOG/WORKLOG/HANDOFF_REPORT.md`、`web/`、`assets/`、`deploy/`、`runtime/`，顶层目录 `红柳云-便携版-v1.4`。
  - 产物：`dist/红柳云-便携版-v1.4.zip`（34.4 MiB，2382 文件）、`dist/红柳云-runtime-win64-py312.zip`（24.4 MiB，zip 根部即 `python.exe`，供首次下载）。`--skip-runtime` 复用已有 `runtime/` 只重新打包。
- `start-web.cmd`（CRLF）：`runtime\python.exe` → 已有 `.venv` → 本机 Python 3.12+ → 自动下载路径；自动下载用 `powershell -NoProfile -ExecutionPolicy Bypass` 执行 `Invoke-WebRequest -Uri '%HLY_RUNTIME_URL%' -OutFile 'runtime-download.zip'` 和 `[System.IO.Compression.ZipFile]::ExtractToDirectory(...)`，失败/缺 `runtime\python.exe` 给中文提示；默认 URL `https://github.com/blckgum/-jszxxjb-/releases/download/v1.4-portable/Hongliuyun-Runtime-win64-py312.zip`。
- `README.md` / `PACKAGING.md` / `INTEGRATION.md` / `CHANGELOG.md` / `WORKLOG.md`：写入便携包用法、构建方法、环境变量 `HLY_RUNTIME_URL`、发布方式与验收记录。
- 发布：`release/v1.4` 分支不提交 zip；GitHub Release `v1.4-portable` 资产名 `Hongliuyun-Portable-v1.4.zip`、`Hongliuyun-Runtime-win64-py312.zip`。

### 4.6 测试工具

- `tests/browser.py`（新增）：`find_browser()` 按 `HLY_BROWSER` → PATH（chromium/chromium-browser/msedge/chrome）→ Windows 标准 Edge/Chrome 路径查找；找不到抛 `RuntimeError`。
- `tests/desktop.py`、`tests/phone.py`：改用 `find_browser()`，不再写死 `shutil.which("chromium")`。
- `tests/test_api.py`：`test_valid_video_and_private_range` 的 FFmpeg 临时目录改到项目 `.tmp/`（本机系统 `%TEMP%` 对 FFmpeg 不可写：`Error opening output ... Permission denied`，退出码 4294967283）。
- `tests/test_weather.py`（新增，7 个用例）：公开接口与 JS/CSP 断言；定位坐标透传与按位置缓存；经纬度配对与范围 422；缓存命中；失败负缓存 + 503 + `Retry-After`；刷新失败返回旧数据；上游 URL 坐标与默认值。
- `.gitignore`：追加 `.tmp/`。

## 5. 验收记录

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 单元/接口测试 | `.venv/Scripts/python.exe -m unittest discover -s tests` | **Ran 42 tests in 74.801s — OK** |
| 桌面 E2E | `.venv/Scripts/python.exe tests/desktop.py` | 通过：登录、教师首页、设置、日/夜关于页、侧栏、浏览器后退 |
| 移动视口 E2E | `.venv/Scripts/python.exe tests/phone.py` | 通过：多尺寸、问卷、反馈、回复、统计、导入、批量停用 |
| 天气（定位） | Edge，`.tmp/check_ui.py` | 登录页天气条、7 天弹窗、教师首页“当前位置”均正常，页面错误 `[]` |
| 创建入口 / 背景图 | 同上 | 工具页 1 个“发布填报/问卷”、0 个“创建问卷”；背景图 CSS 指向 `mountains-light.png` |
| 天气直连兜底 | Edge，`.tmp/check_direct.py`（拦截 `/api/weather`、模拟 Open-Meteo） | 显示模拟数据，直连 URL 带定位坐标，`DIRECT FALLBACK OK` |
| 接口冒烟 | `/api/config`、`/api/weather`、`/api/guest/news` | config `{"demo":true}`；weather 200；guest 404 |
| 便携包构建 | `.venv/Scripts/python.exe tools/build_portable.py --skip-runtime` | 生成便携包 34.4 MiB、runtime zip 24.4 MiB |
| 便携包干净环境启动 | 解压便携包，`PATH=C:\Windows\System32;C:\Windows`（不含 Python），后台启动 `start-web.cmd`（`BROWSER=C:\Windows\System32\hostname.exe` 抑制弹窗） | `runtime\python.exe` 启动成功（随机端口），`/api/config`、`/api/weather`、教师登录、`/api/me` 冒烟通过 |
| 便携 runtime 接口测试 | `runtime/python.exe -B -m unittest discover -s tests -p "test_api.py" -q` | 12 个接口用例全部通过（24.3s） |
| 首次自动下载 runtime | 无 Python 的干净 PATH + 无 `runtime/` 的源码副本 + `HLY_RUNTIME_URL` 指向本地 HTTP 镜像 | 自动下载、解压 `runtime/` 后启动成功（结果见第 4.5 节与最终验证） |

运行测试前注意：`tests/desktop.py` 需 3000 端口有演示服务；`tests/phone.py` 自起临时服务；`.tmp/` 为测试临时目录，交付前可删除。

## 6. 文档

- `INTEGRATION.md`：目录、图片 1 原因、改动表、验收、已知限制。
- `PACKAGING.md`：运行形态、环境变量（含 `HLY_RUNTIME_URL`）、各端最小前置条件、**已实现的 Windows 便携包**（`tools/build_portable.py`、Release `v1.4-portable`、首次自动下载）、后续 PyInstaller/Nuitka → Inno Setup 的 exe 路线、apk（单站点 WebView、HTTPS-only、定位权限、文件选择/下载、签名）方案、C5e 与便携包验收清单。exe/apk 未制作。
- `README.md`、`FRONTEND.md`、`DEPLOYMENT.md`：入口合并、天气代理/定位/直连兜底、测试浏览器说明。
- `WORKLOG.md`：新增“整合修订（2026-12-24 深夜）”，记录单入口、背景图、天气定位与直连兜底、42 项测试。
- `CHANGELOG.md`：新增 v1.4 条目（整合修复与天气定位/直连兜底）。

## 7. 已知限制

1. 未在华为 C5e 真机验证；仅 Edge 桌面 + 1024×960 移动视口通过。原有 H5 兼容代码（`:has` 替代、`color-mix`/`dvh` 回退、两阶段预加载）未改。
2. 已完成 Windows 免安装便携包（runtime + 源码 zip）及其首次自动下载；exe 安装包与 apk 尚未制作，方案见 `PACKAGING.md`。
3. MinIO / ntfy 未连真实服务；不配置时自动本地磁盘与关闭推送。
4. 天气：优先服务器代理；服务器禁外网时前端尝试直连 Open-Meteo（需平板可上网，CSP 已放行）；都不可用显示缓存或离线示例，不影响登录、发布、填报。定位需 HTTPS 或 localhost 及授权，拒绝则用上海金山。
5. `--demo`/`--local` 强制绑定 `127.0.0.1`；平板访问需正式模式 + Nginx HTTPS 反代。正式模式 Cookie 自动 `Secure`，代理头只信任 `127.0.0.1`。
6. `start-web.cmd` 每次启动都会执行 `pip install`；依赖已装齐时可离线快速通过。
7. `.venv/`、`runtime/`、`dist/` 为机器相关/构建产物；拷给其他机器前建议删除 `.venv/`、`runtime/`、`dist/`、`demo-data/`、`.tmp/`、`__pycache__/`。当前 `demo-data/` 因演示服务存在。
8. 便携包与自动下载仅支持 Windows x64；首次自动下载约 24 MiB 运行时，需要能访问 GitHub（或通过 `HLY_RUNTIME_URL` 指向校内镜像）。本机首次下载测试时，本地镜像与正式 GitHub Release 地址均需实测。
9. 未做大范围代码审计；除第 3 节列表外，其余业务模块与 feat 基线一致。

## 便携版更新交接

分支使用 `release/v1.4`，便携发布使用 `v1.4-portable`。完整包内置运行时，源码可配合本地 `runtime.zip`。独立运行时沿用原文件。校内镜像配置、排错及验收见 [PACKAGING.md](PACKAGING.md)。
