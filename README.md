# 红柳云 · 上海市金山中学新疆籍学生智慧管理系统

**v1.4 便携版** · [下载 Windows x64 完整包](https://github.com/blckgum/-jszxxjb-/releases/download/v1.4-portable/Hongliuyun-Portable-v1.4.zip) · [版本记录](https://github.com/blckgum/-jszxxjb-/blob/release/v1.4/CHANGELOG.md) · [校内部署](https://github.com/blckgum/-jszxxjb-/blob/release/v1.4/DEPLOYMENT.md) · [前后端接口](https://github.com/blckgum/-jszxxjb-/blob/release/v1.4/FRONTEND.md)

红柳云把学校日常使用的通知、校园资讯、问卷填报和实名反馈集中在一个网页里。教师可以按年级、班级或个人分发内容，学生登录后就能看到还有哪些通知没读、哪些表没交。每次发布都有对应的收件名单，教师可以据此核对进度、查看回答和导出结果。

例如，班主任周五要收集周末活动意向，可以提前设定发布时间，选择本班学生，再添加单选题和备注栏。学生在平板上填完后，教师可以直接查看未提交名单。若题目在学生作答期间更新，系统会要求重新核对，避免把原来的回答记到新问题上。

| 使用者 | 常用操作 | 范围与限制 |
| --- | --- | --- |
| 学生 | 查看未读通知、未读反馈和待填项目，阅读资讯，在线预览图片和 PDF | 只接收发给自己的内容。每份问卷实名提交一次，反馈每人每小时最多一条 |
| 教师 | 发布、定时发布、编辑与撤回，查看收件明细、回复反馈、导出 Excel | 发布范围和管理权限分别配置。普通教师查看自己发布的内容和回答 |
| 管理员 | 导入账号、批量设置学生职务、启停账号、重置密码、审核内容 | 职务与系统权限分开管理。新增管理员需要在服务器本机操作 |

### 版本与协作

本页对应 [release/v1.4 整合分支](https://github.com/blckgum/-jszxxjb-/tree/release/v1.4)。教师试用请选择 [v1.4-portable 发布页](https://github.com/blckgum/-jszxxjb-/releases/tag/v1.4-portable)中的完整包。GitHub 自动生成的源码 ZIP 不含 Windows 运行时。

| 贡献者 | 主要工作 |
| --- | --- |
| [@pzx0913-code](https://github.com/pzx0913-code) | 前端界面与交互、天气详情、主题设计、平板适配和关于页 |
| [@blckgum](https://github.com/blckgum) | 后端服务、数据与权限管理、前后端整合、测试和便携版发布 |

## 系统架构

教师、学生和管理员共用同一套 Web 页面。下面的两条入口分别对应单机试用和校内多人访问。校内部署时，只有服务器需要安装运行环境，教师电脑和学生平板用浏览器访问学校提供的 HTTPS 地址。

```mermaid
%%{init: {"flowchart": {"nodeSpacing": 20, "rankSpacing": 42, "padding": 8}}}%%
flowchart TB
    subgraph entry["访问入口 · 按使用场景选择"]
        local["本机试用<br/>浏览器访问 127.0.0.1"]
        devices["校园网<br/>教师电脑 · 学生平板 · 管理员电脑"]
        proxy["Nginx 反向代理<br/>HTTPS 443 · WebSocket 转发"]
        devices --> proxy
    end
    subgraph server["应用主机 · Uvicorn + FastAPI"]
        app["main.py · 请求检查与路由<br/>web/ 页面和 assets/dist/ 资源"]
        auth["accounts.py<br/>会话与权限"]
        pub["publishing.py<br/>通知、资讯、问卷和反馈"]
        task["scheduled.py<br/>APScheduler 定时检查"]
        sheets["spreadsheets.py<br/>Excel 导入导出"]
        files["media.py · video.py<br/>图片、文档、视频处理"]
        events["live.py · push.py<br/>刷新事件和推送队列"]
        meteo["weather.py<br/>按位置缓存天气"]
        app --> auth
        app --> meteo
        auth --> pub
        auth --> sheets
        auth --> files
        task -->|到期校验| pub
        pub -->|发布事件| events
    end
    subgraph store["数据与附件 · 不向浏览器直接开放"]
        vault[("管理员凭据库<br/>private/admins.sqlite3")]
        db[("业务库 school.sqlite3<br/>账号、收件、回答、任务、审计")]
        media["本地 media/ 或校内私有 MinIO"]
    end
    local -->|本机 HTTP| app
    proxy -->|同机回环地址| app
    auth --> vault
    auth --> db
    pub --> db
    sheets --> db
    files --> db
    files -->|文件内容| media
    events -.->|按需配置| ntfy["校内 ntfy"]
    meteo -.->|需要外网| upstream["Open-Meteo"]
```

- **单机试用**使用独立的演示库。启动脚本默认尝试 3000 端口，被占用时自动换到空闲端口。每台设备的 `127.0.0.1` 都指向自身，平板无法用这个地址连接教师电脑。
- **校园部署**由一台服务器统一保存账号和业务数据。学校配置域名、证书和反向代理后，多台终端可共享同一套账号。校内通知和填报不依赖外网天气服务。
- **存储与备份**默认使用 SQLite 和本地附件。升级前先停服，成套备份 `data/` 下的业务库、管理员凭据库、头像和附件。使用 MinIO 时还要备份对应存储桶。不要把这些数据放入 Git 或公开便携包。
- **可选服务**包括 FFmpeg 视频转码、MinIO 对象存储和 ntfy 提醒。WebSocket 已提供刷新事件接口，网页订阅和设备提醒仍需接入。部署要求见[组件配置](https://github.com/blckgum/-jszxxjb-/blob/release/v1.4/DEPLOYMENT.md)。

### 一份问卷从发布到汇总

```mermaid
sequenceDiagram
    participant T as 教师网页
    participant A as FastAPI 服务
    participant D as SQLite
    participant S as 学生网页
    T->>A: 选择接收范围并预览人数
    A->>D: 按教师权限筛选有效学生
    D-->>A: 返回匹配名单
    A-->>T: 显示预计人数
    alt 定时发布
        T->>A: 提交问卷与北京时间
        A->>D: 保存任务并预留附件
        A->>A: 到期后复核发布权限和截止时间
    else 立即发布
        T->>A: 确认发布
    end
    A->>D: 按实际发布时的名单写入问卷和收件记录
    S->>A: 打开待填项目
    A-->>S: 返回题目、截止时间和版本号
    S->>A: 提交答案和所见版本号
    alt 内容已变更、已截止或重复提交
        A-->>S: 拒绝写入并说明原因
    else 校验通过
        A->>D: 同一事务保存答案并更新提交数
        A-->>S: 提交成功
    end
    T->>A: 查看收件明细或导出 Excel
    A->>D: 按授权查询结果
    A-->>T: 返回提交状态和回答
```

定时任务由服务器每 5 秒检查一次，教师关闭网页后仍可执行。服务器停机期间任务保存在数据库中，恢复后会重新检查。发布时确定的收件名单保持不变，后来新增的账号不会自动补收。已有学生提交后，教师可以修改说明和截止时间，题目会锁定。

## 在电脑上启动

**教师电脑推荐使用 [Windows x64 完整便携包](https://github.com/blckgum/-jszxxjb-/releases/download/v1.4-portable/Hongliuyun-Portable-v1.4.zip)**。全部解压到可写目录，双击 `start-web.cmd`。已内置 Python 3.12 和依赖，启动无需联网。实时天气需要网络。默认进入演示库，已有 `data/school.sqlite3` 时进入本机独立库。校内多人共用请按[部署方案](https://github.com/blckgum/-jszxxjb-/blob/release/v1.4/DEPLOYMENT.md)配置 HTTPS。

### 使用源码
1. 离线安装时，在能联网的电脑下载[独立运行时](https://github.com/blckgum/-jszxxjb-/releases/download/v1.4-portable/Hongliuyun-Runtime-win64-py312.zip)，改名为 `runtime.zip`，放在 `start-web.cmd` 旁。保留 `tools/` 目录。首次启动会校验并解压，以后直接使用 `runtime/`。
2. Windows 双击 `start-web.cmd`。没有上述两种运行时时，脚本尝试本机 Python 3.12+ 并用 pip 安装依赖。没有可用 Python 才自动下载约 24 MiB 的运行时，可通过 `HLY_RUNTIME_URL` 指定校内镜像。macOS 或 Linux 需要 Python 3.12+，执行 `sh start-web.command`。
3. 默认端口占用时自动选用空闲端口。以终端打印的网址为准，默认地址为 [http://127.0.0.1:3000/](http://127.0.0.1:3000/)。保持终端运行，按 Ctrl+C 停止。

也可在 Python 3.12+ 虚拟环境中手动运行。

```sh
python -m pip install -r requirements.txt
python main.py --demo --open-browser
```

在本机地址后加 `/phone` 可切换手机和平板视口，检查横竖屏布局。该页面仅模拟浏览器尺寸，华为 C5e 真机仍需单独验收。

仅供本机演示。可直接点学生端、教师端、管理员端。账号为 student、teacher、admin，另有高一 1 班教师 teacher2。公开演示口令为 DemoOnly2026。样例库保存在 demo-data/，不要填真实个人信息。正式模式使用独立的 data/，无预设用户。每台设备的 127.0.0.1 都只指向它自己，校园多人访问见[部署说明](https://github.com/blckgum/-jszxxjb-/blob/release/v1.4/DEPLOYMENT.md)。

## 五分钟验收

1. 教师端点击「发布填报/问卷」，填写标题、题目和选项。在发布对象中选择高一 1 班，确认人数并发布。普通教师只能查看本人发布的内容和结果，审核权限单独授权。
2. 学生端点待填项目，提交后查看已提交状态。点通知或反馈进入详情消除未读。反馈页可选接收人并实名提交。所有接收人共用每名学生滚动 3600 秒一次的限额。选择陈老师后可切回 teacher 回复。
3. 教师端点最近发布的填报/问卷，查看收件明细和个人回答。针对反馈的回复只发给原学生。教师另行发布的反馈按其所选收件人分发。
4. 管理员端进入账号管理，下载模板，替换示例行，以 UTF-8 CSV 保存并导入。可跨页勾选账号，批量启用、停用、重置密码。每批最多 100 人。临时密码只在成功时返回一次，逐人分发后删除临时文件。新账号首次改密后必须重新登录。
5. 教师打开自己发布的通知或资讯，点编辑内容或撤回。编辑会重置已读状态，收件人不变。撤回后收件箱移除内容。管理员可从信息管理审核内容。
6. 进入“设置 → 关于”，核对版本、项目简介、署名、监制和六项技术支持。左上角箭头、浏览器后退均回到设置。日夜模式由上一级设置控制。介绍中的考勤和活动管理为项目规划，本版未提供独立模块。技术支持栏用于标注开发工具。

## 界面与使用边界

- 在设置中可切换日夜模式和五套主题。赛里木湖、薰衣草、胡杨和草原都有独立的日夜背景，底部装饰可单独关闭。
- 天气页展示七日预报、出行与穿衣建议。默认地点为上海金山，允许定位后才使用设备位置。服务端按位置缓存 30 分钟。代理失败时浏览器可能直接向 Open-Meteo 发送查询坐标。学校如有限制外联的要求，部署前请核对定位和直连策略。离线示例不能用于判断实际天气。
- 本版提供浏览器端和 Windows 便携包。游客资讯入口已移除，学生职务切换和忘记密码申请已有接口，尚无完整页面。Android WebView 与 APK 仍在规划中，详见[打包方案](https://github.com/blckgum/-jszxxjb-/blob/release/v1.4/PACKAGING.md)。

## 名单导入与导出

在“账号管理 → CSV / Excel 批量导入”下载模板。每批最多 100 人，网页支持 UTF-8 CSV（100 KB 以内）和单工作表 XLSX（1 MiB 以内）。账号列建议设为文本以保留前导零。请先将公式转为值。管理范围内的名录和完整收件结果可分别导出为 Excel，每次最多 5000 人。

```csv
账号,姓名,角色,年级,班级,可管理学生账号,职务,头像
s001,示例同学,新疆籍学生,高一,1班,否,班长|副主席,示
t001,示例老师,教师,高一,1班,否,班主任,师
```

- 账号 3–40 位，首位为英文或数字，后续还可用点、下划线、短横线。重复账号整批拒绝。学生必须填写年级和班级。
- 仅管理员可导入教师。教师年级和班级都空表示全校，只有年级表示全年级，二者都有表示指定班级。第六列为“是”时授予范围内学生账号管理权限，包含重置密码，仅授予获批人员。禁止通过导入创建管理员。
- 网页导入支持上方完整八列模板，也可只保留前六列，或保留前七列加入职务。角色可填“学生”“新疆籍学生”或“教师”。多个职务用竖线隔开。学生可选班长、主席、副主席、部长、副部长，职务接口只接受老师导入的选项。教师可填民族教育管理办公室主任、民族教育管理办公室副主任、内派教师、班主任。主任与副主任也可用简称。所有职务均不授予额外权限。
- 头像留空时取姓名首字，可填一至两个汉字、字母、数字或已放入正式服务器 `data/avatars/` 的照片文件名。仅接受 jpg、jpeg、png、webp，文件名需为汉字、字母、数字、下划线或短横线，禁止路径和符号链接。照片由学校审核和维护。
- 授权老师用下方 profiles 命令及八列模板整体替换姓名、职务和头像，空职务或头像会清除原值。角色、年级、班级、管理权限须与原记录一致。学生不能修改姓名和头像。停用保留历史，本版不含调班、毕业归档或账号永久删除。

### 在电脑上使用八列名单

在项目目录用 UTF-8 保存如上格式的文件，先启动本机演示服务。用项目虚拟环境的 Python 运行下列命令，按提示输入管理员密码。在 Windows 下可将 python 换成 `.venv\Scripts\python.exe`。正式站点换为学校实际 HTTPS 地址。

```sh
python roster.py http://127.0.0.1:3000 admin roster.csv --import-to passwords.csv
python roster.py http://127.0.0.1:3000 admin updated.csv --profiles
```

第一条新建账号，只写入新文件。第二条更新已有账号。只在受控目录存放名单及临时密码文件，逐人交付后删除凭据。不要将这些 CSV 上传到 Git。

### 发布与附件限制

- 问卷为实名，每人每项只交一次。长文为纯文本，至多 10 万字符。截止时间按北京时间。每篇最多 9 个附件。
- 图片支持 JPEG、PNG、WebP，单张至多 10 MiB、2000 万像素，转为 JPEG，最长边 2200 像素。MP4 上限 50 MiB。要启用转码和视频封面，请在服务器安装 FFmpeg、ffprobe，确保可用 libx264 和 AAC 编码器。

## 开发和测试

FastAPI + SQLite WAL，数据库和媒体文件保存在静态目录以外。启动时建表。写入请求需要 X-HLY 请求头值为 1，媒体上传与 XLSX 预检发送原始文件字节，其他写入通常使用 JSON。业务接口以 /api 为前缀。使用同源 Cookie 会话。前端通过 web/app.js 调用，测试用例中有请求实例。

| 模块 | 关键接口 |
|---|---|
| 认证 | POST /login、/logout、/password，GET /me、/me/avatar，POST /me/duty、/recovery |
| 账号 | GET /accounts，POST /accounts/import、/accounts/profiles、/accounts/batch、/accounts/{uid}/reset、/accounts/{uid}/status |
| 名单 | GET /groups、/students、/teachers，POST /audience |
| 发布 | GET /home，GET、POST /posts，GET、PATCH、DELETE /posts/{id}，GET /posts/{id}/results、/posts/{id}/statistics |
| 定时任务 | GET、POST /scheduled-posts，DELETE /scheduled-posts/{id} |
| Excel | POST /accounts/xlsx/preview，GET /accounts/xlsx/template、/accounts/xlsx/export、/posts/{id}/results.xlsx |
| 天气 | GET /weather（公开；服务端代理 Open-Meteo，支持 `?lat=&lon=` 定位查询；前端直连 Open-Meteo 兜底；登录页无需登录即可显示） |
| 消息 | WebSocket /live，GET、POST /push |
| 学生 | POST /posts/{id}/read、/posts/{id}/submit |
| 私人反馈 | GET、POST /messages，GET /messages/{id}，POST /messages/{id}/reply |
| 附件 | POST /media，GET /media/{id}，DELETE /media/{id} 仅限本人未发布文件 |

激活虚拟环境后执行。视频用例需要系统 FFmpeg 和 libx264，否则会跳过或无法生成样片。桌面与手机检查会自动查找 Chromium、Edge、Chrome（也可用环境变量 `HLY_BROWSER` 指定浏览器可执行文件），不再要求系统必须有 `chromium` 命令。

```sh
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
python tests/desktop.py
python tests/phone.py
```

本次整合的验收结果、已知限制见[整合与验收报告](https://github.com/blckgum/-jszxxjb-/blob/release/v1.4/INTEGRATION.md)；环境变量、平板最小前置条件以及以后打 exe/apk 的路线见[打包与最小前置条件](https://github.com/blckgum/-jszxxjb-/blob/release/v1.4/PACKAGING.md)。

测试使用独立临时数据库。桌面检查需要先在默认端口运行本机演示服务，使用默认演示账号。开发时不要把数据库、媒体、账号表、私钥、临时密码或运行日志加入版本库。

可选联调用 `python tests/services.py` 启动只绑定本机的临时 MinIO 和 ntfy 测试容器，需要 Docker 及脚本指定的镜像。测试镜像仅用于开发。

ECharts 和 PDF.js 已打包到 `assets/dist/`。重建资源时使用 Node.js 22.13 或更高的受支持版本，在项目根目录先运行 `npm ci --prefix assets`，再分别运行 `npm run build --prefix assets` 和 `npm run build:pdf --prefix assets`。第三方许可随资源分发。
