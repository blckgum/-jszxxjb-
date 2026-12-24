# 红柳云 · 前后端整合与验收报告

- 整合目录：`D:\Proj新疆学生智慧管理系统\红柳云-整合版`
- 整合基线：`feat/frontend-redesign`（已包含 `main` 的后端全部模块），本地复制；已推送 GitHub 分支 `release/v1.4` 与标签 `v1.4`，详见 [HANDOFF_REPORT.md](HANDOFF_REPORT.md)
- 验证环境：Windows x64、Anaconda Python 3.14.7、Microsoft Edge、FFmpeg 7.1.1（项目外）
- 日期：2026-12-24

## 1. 目录结构

根目录就是 FastAPI 后端，`web/` 就是前端，后端通过 `/static` 直接托管前端，单一服务、单一端口。

```
红柳云-整合版/
├── main.py  accounts.py  publishing.py  scheduled.py  spreadsheets.py
├── media.py  live.py  push.py  storage.py  db.py  sample.py  roster.py
├── admin_store.py  video.py  weather.py        # weather.py 为本次新增
├── web/                                        # 前端（HTML/CSS/JS、主题图、手机演示页）
├── assets/                                     # 已打包的 ECharts、PDF.js
├── deploy/                                     # 部署配置模板
├── tests/                                      # 单元/接口/桌面/手机测试
├── requirements.txt  requirements-test.txt
├── start-web.cmd  start-web.command            # 本机启动脚本（自动探测 Python / 首次下载 runtime）
├── tools/build_portable.py                     # 便携包构建脚本（dist/ 为本地产物，不入库）
├── README.md  FRONTEND.md  DEPLOYMENT.md
├── INTEGRATION.md（本文件）  PACKAGING.md（环境变量、最小前置条件、exe/apk 打包方案）
├── HANDOFF_REPORT.md（改动交接）
├── WORKLOG.md  CHANGELOG.md
```

## 2. 图片 1 报错原因与修复

图片 1 提示：

```
No suitable Python runtime found
Pass --list (-0) to see all detected environments on your machine
or set environment variable PYLAUNCHER_ALLOW_INSTALL to use winget
or open the Microsoft Store to the requested version.
```

原因：旧版 `start-web.cmd` 写死了 `py -3.12 -m venv .venv`，而本机 `py` 启动器只登记了 Python 3.13（`python` 命令是 Anaconda 3.14.7），没有 3.12，于是 `py` 启动器直接报找不到运行时，与应用代码无关。

修复（`start-web.cmd`，换行符保持 CRLF）：

1. 有 `runtime\python.exe` 时优先使用便携运行时，完全不需要本机 Python。
2. 已有可用 `.venv`（实测 `import sys` 成功）时直接复用；损坏的 `.venv` 会删除重建。
3. 否则依次探测 `py -3.12`、`py -3.13`、`py -3.14`、`py -3`、`python`，要求版本 `>= 3.12`（探测成功率已在本机验证：选中 `py -3.13`）。
4. 都找不到时通过 PowerShell 从 GitHub Release `v1.4-portable` 自动下载约 24 MiB 的 runtime zip 并解压到 `runtime/` 后启动（可用 `HLY_RUNTIME_URL` 指向校内镜像）；下载失败给出中文提示和手动安装指引。不再直接抛出 `py` 启动器的英文报错。
5. `start-web.command` 同步改为探测 `python3.12/3.13/3.14/3/python` 并校验 `.venv`。

所以：本机双击 `start-web.cmd` 现在可以正常用 3.13 或 3.14 启动；没有 Python 的电脑会自动获取 runtime；给老师的免安装便携包已自带 `runtime/`（见 [PACKAGING.md](PACKAGING.md)），不依赖目标机器装 Python。

## 3. 本次整合修改

| 项目 | 修改 | 原因 |
| --- | --- | --- |
| 天气同源代理 + 定位 + 直连兜底（`weather.py`、`web/weather.js`、`main.py`） | 公开接口 `GET /api/weather` 支持 `?lat=&lon=`，服务端请求 Open-Meteo 并按位置缓存（最多 32 个位置、30 分钟、失败冷却 60 秒、刷新失败返回旧数据、完全不可用 503）；前端优先用浏览器定位（`getCurrentPosition`，拒绝/超时/不可用则用上海金山 30.74,121.34），先请求同源接口，失败后直连 Open-Meteo，仍失败则用离线演示数据；CSP `connect-src` 放行 `https://api.open-meteo.com`；页面位置标注“当前位置”或“上海金山” | 修复原浏览器直连被 CSP `default-src 'self'` 拦截、页面一直走离线数据的问题；服务端代理不可用时仍可直连；定位让天气更贴合学生所在位置 |
| 登录页/首页天气 | 保持原 `{current,daily}` 字段与界面结构；仅位置文案改为跟随 `data.location`（“当前位置”/“上海金山”），弹窗标题同步 | 保持同学的前端设计与主题 |
| 合并创建入口 | `web/app.js` 首页快捷项与工具页只保留一个「发布填报/问卷」按钮，统一走 `go:create/form`；移除单独的“创建问卷”快捷项和工具页按钮；新建表单标题显示“发布填报/问卷”；`tests/phone.py` 同步改为走该入口；后端 `form`/`survey` 类型与旧问卷数据的展示、结果统计保持兼容 | 填报与问卷创建界面重复，保留一个入口；`tests/phone.py` 改后仍能完成“创建问卷”全流程验证 |
| 恢复灰色水墨山背景 | 用 `main` 分支的 `web/mountains-light.png`、`web/mountains-dark.png` 覆盖 feat 的酒红色版本；其余主题图未动 | 修复改版后默认主题背景山颜色变化 |
| 启动脚本 | `start-web.cmd` / `start-web.command` 版本探测、`.venv` 校验、中文错误提示；无 runtime 且无 Python 时自动下载解压 runtime（`HLY_RUNTIME_URL` 可覆盖） | 修复图片 1，并让无 Python 的电脑首次双击即可运行 |
| 便携版构建 | 新增 `tools/build_portable.py`：生成 `dist/红柳云-便携版-v1.4.zip`（34.4 MiB，源码 + Python 3.12 embeddable runtime + 依赖）与 `dist/红柳云-runtime-win64-py312.zip`（24.4 MiB，供首次运行下载） | 老师电脑无需安装 Python，可离线双击运行 |
| 发布 | 源码与构建脚本推送 `release/v1.4`；zip 作为 GitHub Release `v1.4-portable` 资产（`Hongliuyun-Portable-v1.4.zip`、`Hongliuyun-Runtime-win64-py312.zip`），不入库 | 避免把 34 MB 二进制塞进 git 历史 |
| 测试浏览器 | 新增 `tests/browser.py`：按 `HLY_BROWSER` → PATH 中的 chromium/msedge/chrome → Windows 标准安装路径查找，找不到再提示 | 原测试写死 `shutil.which("chromium")`，本机只有 Edge，桌面/手机测试无法运行 |
| 视频测试临时目录 | `tests/test_api.py` 的视频用例把 FFmpeg 临时目录放到项目 `.tmp/` 下 | 本机系统 `%TEMP%` 对 FFmpeg 不可写（`Permission denied`，退出码 `4294967283`），是环境问题；改到项目目录后通过 |
| 新增测试 | `tests/test_weather.py` 7 个用例 | 覆盖公开接口（含 JS 与 CSP 断言）、定位坐标透传与分位置缓存、经纬度配对与范围校验、缓存命中、失败负缓存与 503、过期数据兜底、上游 URL 坐标与默认值 |
| `.gitignore` | 追加 `.tmp/`、`dist/` | 测试临时目录、便携包产物不入库 |

未改动的部分：其余后端业务逻辑、数据库结构、主题/布局/样式、发布与审核规则均保持 feat 分支原样（按“astra 已跑过一遍，不花很多时间审计代码”的说明处理）。

## 4. 验收结果

以下均在整合目录内实际执行：

| 项目 | 命令/方式 | 结果 |
| --- | --- | --- |
| 依赖安装 | `.venv`（Python 3.14.7）安装 `requirements.txt` + `requirements-test.txt` | 成功 |
| 后端与接口测试 | `.venv/Scripts/python.exe -m unittest discover -s tests` | **42 个用例全部通过**（约 75s；含 `tests/test_weather.py` 7 个） |
| 桌面端 E2E | `.venv/Scripts/python.exe tests/desktop.py`（Edge） | 通过：登录、教师首页、设置、日/夜模式关于页、侧栏、浏览器后退 |
| 移动端 E2E | `.venv/Scripts/python.exe tests/phone.py`（Edge，1024×960 视口模拟） | 通过：多尺寸、问卷、反馈、回复、统计、导入、批量停用 |
| 创建入口 UI | Edge 检查工具页 | 只有 1 个“发布填报/问卷”按钮、0 个“创建问卷”；背景图 CSS 指向 `mountains-light.png`（主分支灰色版） |
| 天气接口 | `GET http://127.0.0.1:3000/api/weather` | 200，约 1.3s，返回实时数据（当时 7.7°C、WMO 51） |
| 天气页面（定位） | Edge 打开登录页/首页，授权定位为北京 | 登录页显示实时天气条（如“-3°C 晴 -4°–1°”），弹窗标题“当前位置 · 一周天气”，教师首页显示“晴 · 当前位置”，**无页面报错** |
| 天气直连兜底 | Edge 拦截所有 `/api/weather`，放行 Open-Meteo 模拟响应 | 页面显示模拟数据（-17°C），确认使用带定位坐标的直连 URL，CSP 未拦截 |
| 首页与登录接口 | `/api/config`、`/api/me` | `config` 正常；未登录访问 `/api/me` 返回 401 属预期 |
| 便携包构建 | `.venv/Scripts/python.exe tools/build_portable.py --skip-runtime` | 生成便携包 34.4 MiB、runtime zip 24.4 MiB |
| 便携包干净环境启动 | 解压便携包，`PATH=C:\Windows\System32;C:\Windows`（不含 Python），后台启动 `start-web.cmd` | `runtime\python.exe` 启动成功，`/api/config`、`/api/weather`、登录、`/api/me` 冒烟通过 |
| 便携 runtime 接口测试 | `runtime/python.exe -B -m unittest discover -s tests -p "test_api.py" -q` | 12 个接口用例全部通过（24.3s） |
| 无 runtime 首次自动下载 | 无 Python 的干净 PATH + 源码副本 + `HLY_RUNTIME_URL` 指向本地镜像 | 自动下载解压 runtime 后启动成功；使用正式 Release 地址复测（结果见交接报告） |

启动方式：在整合目录双击 `start-web.cmd`（已有 `.venv`，离线也能启动），或 `.venv\Scripts\python.exe main.py --demo`。演示账号 student / teacher / admin / teacher2，口令 `DemoOnly2026`；演示数据在 `demo-data/`（当前演示服务运行时生成；清理后首次 `--demo` 会自动重建）。本机演示只绑定 `127.0.0.1`，其他设备访问需要按 [DEPLOYMENT.md](DEPLOYMENT.md) 的校园正式部署方式（Nginx HTTPS 反代）。

## 5. 已知限制与说明（如实记录）

1. **未在华为平板真机验证**：本机没有 C5e 平板；已验证 1024×960 移动视口与 Edge，代码中针对 HarmonyOS 3.0 C5e 的 H5 兼容处理按原样保留。真机验收清单见 [PACKAGING.md](PACKAGING.md)。
2. **未打包 exe/apk**：已完成 Windows x64 免安装便携包（runtime + 源码 zip，见 [PACKAGING.md](PACKAGING.md)）；exe 安装包与 apk 仍只有方案，未制作。
3. **MinIO / ntfy 未联调真实服务**：未配置这些环境变量时系统自动使用本地磁盘存储、关闭设备推送，不影响日常使用；需要时按部署文档配置并跑 `python tests/services.py`（需 Docker）。
4. **天气依赖外网**：优先由服务器访问 Open-Meteo；服务器禁外网而平板可上网时，前端会自动直连 Open-Meteo 兜底；两者都不通时显示缓存或离线示例数据，不影响登录、发布、填报。可用 `HLY_WEATHER_LAT`/`HLY_WEATHER_LON` 改默认坐标；浏览器定位需要 HTTPS（或 localhost）及用户授权。
5. **入口最终决策**：经过一次“恢复创建问卷入口”后，按用户要求改为只保留单一「发布填报/问卷」入口（`go:create/form`）。旧问卷数据的查看、明细和统计仍兼容；`tests/phone.py` 已改为通过合并入口创建。
6. **视频转码依赖 FFmpeg**：可选组件；未安装时 MP4 相关能力受限，图片、PDF、文本等不受影响。
7. `.venv/` 是本次为验证在本机创建的虚拟环境，保留它可直接离线启动；若要把目录拷给其他电脑或作为源码归档，建议删除 `.venv/`、`demo-data/`、`.tmp/`、`__pycache__/`、`dist/`、`runtime/` 后再分发（启动脚本会自动重建或下载）。便携包请用 `tools/build_portable.py` 重新生成。
8. **首次自动下载依赖 GitHub 可达**：默认地址为 Release `v1.4-portable` 资产；学校网络不能访问 GitHub 时，请使用完整便携包离线分发，或把 runtime zip 放到校内镜像并设置 `HLY_RUNTIME_URL`。本地磁盘占用不会因自动下载而减少（解压后约 300 MB），省下的是 git 仓库/源码包体积。

## 启动脚本联调

完整包在无系统 Python 的环境检查配置、天气、教师登录和本人资料。断外网时天气可返回 503，其他业务仍应可用。源码模式还需检查同目录 runtime.zip、镜像首次下载、再次启动复用和校验失败中止。
