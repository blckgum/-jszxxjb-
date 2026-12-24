# 红柳云 · 环境变量、最小前置条件与 exe/apk 打包方案

> 整合版 v1.4 已完成 Windows x64 **免安装便携包**（`dist/红柳云-便携版-v1.4.zip`，GitHub Release `v1.4-portable` 提供下载）；exe 安装包与 apk 仍未执行，本文中这两项只是路线、前置条件和验收清单。目标：让华为平板端只做“打开网页”这件事，把依赖都留在服务器/电脑侧。

## 1. 三种运行形态（先选形态，再谈打包）

| 形态 | 跑在哪里 | 平板需要什么 | 电脑/服务器需要什么 |
| --- | --- | --- | --- |
| A. 本机演示 | 教师电脑，`127.0.0.1:3000` | 不能访问（`127.0.0.1` 只指设备自身） | 免安装便携包（自带 runtime），或 Python 3.12+（首次装依赖可联网），或无 Python 时首次自动下载运行时 |
| B. 校园服务器（推荐给平板用） | 信息老师管理的电脑/服务器 | 浏览器或 WebView APK + 校园网 HTTPS 地址 | 1 个常驻服务进程 + `data/` 可写目录 + Nginx HTTPS（证书在校内可信） |
| C. 平板本地独立运行 | 华为平板本身 | 不适用 | 不推荐：需把 Python/FastAPI/SQLite 嵌入 APK（Chaquopy 等），体积大、维护成本高、未验证 |

**核心结论**：平板（华为擎云 C5e / HarmonyOS 3.0）上**不要装 Python、不要装数据库、不要管 MinIO/ntfy/FFmpeg**。平板只是客户端；账号、媒体都在服务端。最小前置条件 = 能访问校园 HTTPS 站点 + 一个现代浏览器（Edge/Chrome/华为浏览器，或一个几十 KB 起的 WebView 壳 APK）。天气优先由服务端代理；服务端代理失败时，若平板可上网会直连 Open-Meteo 兜底，两者都不通则显示缓存或离线示例，不影响登录与填报。

## 2. 环境变量（服务端进程，应用**不会**自动读取 `.env`）

在启动前用系统环境变量/服务管理器设置；同一组必须全部配置，否则自动退回默认本地方案。

| 变量 | 作用 | 是否必填 | 默认/说明 |
| --- | --- | --- | --- |
| `HLY_MINIO_URL` `HLY_MINIO_BUCKET` `HLY_MINIO_ACCESS_KEY` `HLY_MINIO_SECRET_KEY` | 对象存储（附件/媒体） | 否（四个一组） | 不配 = 本地磁盘 `data/`；配了需要服务端信任存储证书 |
| `HLY_MINIO_REGION` | MinIO 区域 | 否 | `us-east-1` |
| `HLY_NTFY_URL` `HLY_NTFY_TOKEN` `HLY_NTFY_TOPICS_FILE` | 设备推送（私有 ntfy） | 否（三个一组） | 不配 = 推送功能关闭；`TOPICS_FILE` 是受限 UTF-8 JSON 的绝对路径 |
| `HLY_WEATHER_LAT` / `HLY_WEATHER_LON` | 天气默认坐标（无设备定位时使用） | 否 | `30.74` / `121.34`（上海金山）；首次定位成功时前端会带 `?lat=&lon=` 请求 |
| `HLY_WEATHER_TTL` | 天气成功缓存秒数 | 否 | `1800` |
| `HLY_WEATHER_RETRY` | 天气失败后冷却秒数 | 否 | `60` |
| `HLY_WEATHER_TIMEOUT` | 服务端请求天气超时秒数 | 否 | `4` |
| `HLY_RUNTIME_URL` | 首次启动自动下载运行时的地址（无 `runtime/` 且无本机 Python 时使用） | 否 | 默认 GitHub Release `v1.4-portable` 的 `Hongliuyun-Runtime-win64-py312.zip`（约 24 MiB）；校内可改为本地镜像地址 |
| `HLY_BROWSER` | 仅测试用：指定浏览器 exe | 否 | 不设时自动找 chromium/msedge/chrome |
| `HLY_SCREENSHOTS` | 仅测试用：截图输出目录 | 否 | 不设则不截图 |

其它运行参数（命令行）：`--demo`（演示库）、`--local`（本机独立库 `data/`）、`--init-admin`（正式模式初始化管理员）、`--host`、`--port`、`--open-browser`。注意：

- `--demo`/`--local` 只允许绑定 `127.0.0.1`，**不能直接让平板通过局域网访问**；校园多人访问请使用正式模式 + 反向代理 HTTPS。
- 正式模式下 Cookie 自动带 Secure，反向代理必须终止 HTTPS；代理头只信任来自 `127.0.0.1` 的请求（Nginx 与后端同机）。
- 数据都在 `data/`（`school.sqlite3`、`private/admins.sqlite3`、媒体/头像），备份恢复要成套；不要在页面里混用不同时间的库。

## 3. 各端最小前置条件

### 3.1 本机演示（Windows 教师电脑）
- 有：Windows 10/11 x64、现代浏览器、可写目录。
- Windows 启动顺序为内置运行时、同目录 runtime.zip、本机 Python 3.12+、首次联网下载。完整包可以直接离线启动。
- 可选：FFmpeg（只在需要视频转码/封面时安装，需 libx264 + AAC）；MinIO/ntfy 全不需要。

### 3.2 校园服务器
- 1 个可写目录 + 1 个常驻进程（`python main.py` 或以后打出的 exe）。
- 建议 Nginx 443 HTTPS（学校证书或校内部 CA 证书，平板要信任）。
- 反向代理 `client_max_body_size` 至少覆盖 50 MiB MP4/10 MiB 附件，并透传 WebSocket `/api/live`。
- 可选：MinIO、ntfy、FFmpeg（装了更好，不装系统仍可用）。

### 3.3 华为平板（最终目标）
- 仅需：校园网可达学校 HTTPS 地址 + 浏览器（或 WebView APK）。
- 首次登录后改密；不要使用浏览器“记住密码”保存临时密码；横竖屏都要能看。
- 不需要：Python、SQLite、MinIO、ntfy、FFmpeg。外网天气非必需（服务端代理失败时前端才尝试直连，两者都不通回退缓存/示例）。
- 浏览器定位权限：首次打开登录页会请求位置权限；允许后显示“当前位置”，拒绝/超时则使用默认位置“上海金山”。定位只在 HTTPS（校园正式站点）或 localhost 下可用。

## 4. 桌面打包路线（便携包已实现，exe 安装包以后做）

### 方案 1（已实现，推荐）：便携 Python runtime + 源码 zip
- 构建：项目根目录运行 `.venv\Scripts\python.exe tools/build_portable.py`（已实测用 Python 3.14 的 pip 交叉安装 3.12 win_amd64 依赖；`--skip-runtime` 可复用已有 `runtime/` 只重新打包）。脚本下载 Python 3.12.10 embeddable 到 `runtime/`，写 `python312._pth`（必须含 `python312.zip`、`.`、`..`、`Lib\site-packages`、`import site`，否则无法导入项目模块），按 `requirements.txt` 安装依赖，校验导入后产出：
  - `dist/红柳云-便携版-v1.4.zip`（约 34.4 MiB，解压即用，含源码与 runtime）
  - `dist/红柳云-runtime-win64-py312.zip`（约 24.4 MiB，仅 runtime，供首次运行下载）
- 发布：`release/v1.4` 分支只提交源码与 `tools/build_portable.py`（`dist/` 已在 `.gitignore`），不提交 zip；GitHub Release `v1.4-portable` 上传两个 zip，资产名 `Hongliuyun-Portable-v1.4.zip`、`Hongliuyun-Runtime-win64-py312.zip`。
- 离线源码安装时，将 Release 对应的 `Hongliuyun-Runtime-win64-py312.zip` 改名为 `runtime.zip`，放到 `start-web.cmd` 同目录，保留 `tools/install-runtime.ps1`。不要将完整包改名为运行时。
- 自动下载优先由 PowerShell 使用系统代理，失败后尝试 curl.exe。镜像须提供相同 ZIP 字节。安装程序在解压前检查 SHA-256，先在临时目录解压，成功后才移到 runtime。若有残缺 runtime 目录，请先备份并改名。
- 构建新运行时后，只有在验证依赖和包来源后才更新安装脚本中的校验值。重新压缩也可能改变摘要。本次沿用原始运行时资产。
- 注意：自动下载需要能访问 GitHub；学校内网可提前把 runtime zip 放到校内镜像并用 `HLY_RUNTIME_URL` 指向它；运行时仅支持 Windows x64；zip 解压后约 300 MB（含依赖）。
- 优点：不改代码、不引入打包工具、启动快、杀毒误报少；缺点：是 zip 而不是单个 exe，必要时再套一个自解压启动器或 Inno Setup 安装包。

### 方案 2：PyInstaller / Nuitka 生成 exe
- 入口做一个 `launcher.py`：内部调用 `uvicorn.run(create_app(root), ...)` 并 `webbrowser.open()`；单目录（one-folder）优先，避免 onefile 每次解压慢与更大的误报。
- 需要收集数据：`--add-data "web;web" --add-data "assets;assets"`；隐藏导入常见于 `uvicorn`、`fastapi`、`apscheduler`、`minio`、`openpyxl`、`PIL`、`defusedxml`。
- 注意：`__file__` 改为可执行文件同级目录查找 `web/`；`data/` 必须放可执行文件旁边（不要放进临时解压目录）；数据库/媒体目录需可写；Windows 防火墙放行本机/校园网；杀软误报需代码签名；启动慢 1–3 秒、体积 80–150MB。
- 发布前在 Win10/Win11 实机测试，并保留 `--host/--port` 兼容。

### 方案 3：再加安装器（可选）
Inno Setup / MSIX 把方案 1 或 2 包成安装程序，创建开始菜单快捷方式，服务端可用 NSSM/WinSW 注册为 Windows 服务开机自启。

## 5. apk 打包路线（以后做，不在本次范围）

**APK 是一个单站点 WebView 外壳**，本身不包含 Python 后端。它加载学校服务器的 HTTPS 地址，所有业务、数据、天气代理都在服务器：

1. Android Studio（或用 Gradle 命令行）建一个空 Activity，`minSdk 24`、`targetSdk` 用当前稳定版；JDK 17。HarmonyOS 3.0 的 C5e 基于 Android 兼容层，WebView 内核满足现有兼容处理（项目已去掉 `:has`、`color-mix`、`dvh` 并做了两阶段预加载）。
2. 关键配置：
   - `INTERNET` 权限；`usesCleartextTraffic=false`，只允许 HTTPS。如需在 WebView 中支持定位：加 `ACCESS_COARSE_LOCATION`/`ACCESS_FINE_LOCATION` 权限、动态申请运行时权限，并在 `WebChromeClient.onGeolocationPermissionsShowPrompt` 中处理授权回调；拒绝时页面自动用默认位置。
   - 服务地址来自 `BuildConfig`/资源常量（不写账号密码、不存私钥）。
   - `WebViewClient.shouldOverrideUrlLoading` 只放行同源（学校域名），站外链接用外部浏览器或拦截；`onReceivedSslError` 一律 `cancel()`，不做 `proceed`。
   - `setJavaScriptEnabled(true)`、`setDomStorageEnabled(true)`、`setAllowFileAccess(false)`、`setAllowContentAccess(false)`、`setMixedContentMode(NEVER_ALLOW)`；`WebSettings` 按需开启 `databaseEnabled`。
   - 文件选择：实现 `WebChromeClient.onShowFileChooser` 走 `ACTION_OPEN_DOCUMENT`（上传 CSV/XLSX/图片/PDF 需要）；下载用系统 `DownloadManager`（导出 xlsx/CSV）。
   - 返回键 `webView.canGoBack() ? goBack() : finish()`；横竖屏、键盘、刘海/安全区适配；`onPause/onResume` 与配置变更处理；`WebView.setWebContentsDebuggingEnabled(false)` 于发布版。
   - 网络错误/离线时给本地错误页或重试按钮，不显示英文默认错误页。
3. 用学校自有签名密钥 `./gradlew assembleRelease`，产物 `app-release.apk`；通过 MDM/文件分发安装，`.gitignore` 里排除密钥库与 APK。
4. 备选（零打包）：不写代码，直接在平板浏览器把站点“添加到主屏幕”，效果接近 PWA，后续可无感更新。
5. **不建议**做“完全离线独立 APK”：需要在 APK 里嵌 Python（Chaquopy 等）与 SQLite、并把天气/推送改成可选，复杂度和风险远大于收益；本系统定位是校园服务器 + 移动端 WebView 客户端。

## 6. 验收清单

### 6.1 Windows 便携版 / 首次运行（本机已测，其他电脑仍需抽测）
- 在未装 Python 的干净 Windows 上解压完整便携包，双击 `start-web.cmd` 可直接打开页面并登录。
- 源码目录放入官方 runtime.zip 时应离线解压。无本地包、无 runtime、无可用 Python 时首次下载，成功后二次启动不再下载。
- 断网且无 `runtime/`、无 Python 时给出明确中文提示；`HLY_RUNTIME_URL` 指向本地镜像时可正常安装。
- 360/火绒等安全软件未拦截 PowerShell 下载或运行时解压；学校代理环境下可在镜像中解决。

### 6.2 平板真机验收清单（打包后在 C5e 上执行）
- 安装/首次打开、登录页显示、演示或正式账号登录、首次强制改密。
- 横竖屏切换、1920×1200 与分屏、软键盘弹出时表单不被遮挡。
- 教师端发布通知/问卷、附件/PDF 预览（同源 PDF.js、Range）、学生提交、反馈与回复。
- 文件选择上传 CSV、XLSX 导入与导出下载成功。
- 日/夜模式、5 套主题、首页天气条与一周天气弹窗：允许定位/拒绝定位、服务器可上网/禁外网（平板可直连/完全断网）几种情况下表现合理，不阻塞登录。
- CSP 未拦截直连兜底（`connect-src 'self' https://api.open-meteo.com`），控制台无 CSP 报错。
- 断网重连、切换 Wi-Fi、后台恢复后会话仍有效或正确回登录页；证书更新后可正常访问。
- 相册/相机、屏幕缩放、字体大小放大后布局不破。

## 7. 推荐落地顺序
1. **方案 1 便携包已完成**（v1.4）：本机用无 Python 的干净 PATH 验证了 `runtime\python.exe` 启动、runtime 内跑接口测试；并在无 `runtime/` 的干净源码副本上验证了首次自动下载/解压后启动。仍需在另一台未装 Python 的教师电脑抽测一次。
2. 学校服务器按 [DEPLOYMENT.md](DEPLOYMENT.md) 正式部署（Nginx HTTPS + 数据备份 + 备份恢复演练）。
3. 平板先用浏览器访问学校 HTTPS 地址做真机验收；确认无问题后再按第 5 节做 APK，APK 指向同一地址即可。
