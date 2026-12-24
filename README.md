# 红柳云

上海市金山中学新疆籍学生智慧管理系统 · 电脑本地 Web 版

## 在电脑上启动

**教师电脑推荐使用 [Windows x64 完整便携包](https://github.com/blckgum/-jszxxjb-/releases/download/v1.4-portable/Hongliuyun-Portable-v1.4.zip)**。全部解压到可写目录，双击 `start-web.cmd`。已内置 Python 3.12 和依赖，启动无需联网。实时天气需要网络。默认进入演示库，已有 `data/school.sqlite3` 时进入本机独立库。校内多人共用请按[部署方案](DEPLOYMENT.md)配置 HTTPS。

### 使用源码
1. 离线安装时，在能联网的电脑下载[独立运行时](https://github.com/blckgum/-jszxxjb-/releases/download/v1.4-portable/Hongliuyun-Runtime-win64-py312.zip)，改名为 `runtime.zip`，放在 `start-web.cmd` 旁。保留 `tools/` 目录。首次启动会校验并解压，以后直接使用 `runtime/`。
2. Windows 双击 `start-web.cmd`。没有上述两种运行时时，脚本尝试本机 Python 3.12+ 并用 pip 安装依赖。没有可用 Python 才自动下载约 24 MiB 的运行时，可通过 `HLY_RUNTIME_URL` 指定校内镜像。macOS 或 Linux 需要 Python 3.12+，执行 `sh start-web.command`。
3. 默认端口占用时自动选用空闲端口。以终端打印的网址为准，默认地址为 [http://127.0.0.1:3000/](http://127.0.0.1:3000/)。保持终端运行，按 Ctrl+C 停止。

也可在 Python 3.12+ 虚拟环境中手动运行。

```sh
python -m pip install -r requirements.txt
python main.py --demo
```

仅供本机演示。可直接点学生端、教师端、管理员端。账号为 student、teacher、admin，另有高一 1 班教师 teacher2。公开演示口令为 DemoOnly2026。样例库保存在 demo-data/，不要填真实个人信息。正式模式使用独立的 data/，无预设用户。每台设备的 127.0.0.1 都只指向它自己，校园多人访问见[部署说明](DEPLOYMENT.md)。

## 五分钟验收

1. 教师端点击「发布填报/问卷」，填写标题、题目和选项。在发布对象中选择高一 1 班，确认人数并发布。普通教师只能查看本人发布的内容和结果，审核权限单独授权。
2. 学生端点待填项目，提交后查看已提交状态。点通知或反馈进入详情消除未读。反馈页可选接收人并实名提交。所有接收人共用每名学生滚动 3600 秒一次的限额。选择陈老师后可切回 teacher 回复。
3. 教师端点最近发布的填报/问卷，查看收件明细和个人回答。针对反馈的回复只发给原学生。教师另行发布的反馈按其所选收件人分发。
4. 管理员端进入账号管理，下载模板，替换示例行，以 UTF-8 CSV 保存并导入。可跨页勾选账号，批量启用、停用、重置密码。每批最多 100 人。临时密码只在成功时返回一次，逐人分发后删除临时文件。新账号首次改密后必须重新登录。
5. 教师打开自己发布的通知或资讯，点编辑内容或撤回。编辑会重置已读状态，收件人不变。撤回后收件箱移除内容。管理员可从信息管理审核内容。
6. 进入“设置 → 关于”，核对中英文简介、署名、监制和技术支持。左上角箭头、浏览器后退均回到设置。日夜模式由上一级设置控制。介绍中的考勤和活动管理为项目规划，本版未提供独立模块。技术支持栏用于标注开发工具。

## 已接入和待接入

本目录是 `feat/frontend-redesign` 与 `main` 后端的整合版，已合入同学的新版登录页、首页、5 套新疆主题、天气与穿衣建议、批量职务、5 列/8 列名单等改动。游客只读接口已按需求从前端和后端移除；学生职务切换、忘记密码申请、实时更新和设备订阅目前提供后端接口，原版页面暂无这些入口。天气默认由服务端同源接口 `GET /api/weather` 提供（支持 `?lat=&lon=` 传入设备定位坐标，按位置缓存 30 分钟，失败时回退上次数据或离线示例）；服务端代理不可用时，前端可直连 Open-Meteo 兜底（CSP 已放行 `api.open-meteo.com`）。存储清理、定时夜间模式和诊断导出等界面待后续对接。详见[对接说明](FRONTEND.md)、[整合与验收报告](INTEGRATION.md)、[打包与最小前置条件](PACKAGING.md)。

## CSV 规则

```csv
账号,姓名,角色,年级,班级,可管理学生账号,职务,头像
s001,示例同学,新疆籍学生,高一,1班,否,班长|副主席,示
t001,示例老师,教师,高一,1班,否,班主任,师
```

- 账号 3–40 位，首位为英文或数字，后续还可用点、下划线、短横线。重复账号整批拒绝。学生必须填写年级和班级。
- 仅管理员可导入教师。教师年级和班级都空表示全校，只有年级表示全年级，二者都有表示指定班级。第六列为“是”时授予范围内学生账号管理权限，包含重置密码，仅授予获批人员。禁止通过导入创建管理员。
- 网页批量导入沿用原六列表头和“学生”“教师”角色名。七列和八列使用下方命令行工具。多个职务用竖线隔开。学生可选班长、主席、副主席、部长、副部长，职务接口只接受老师导入的选项。教师可填民族教育管理办公室主任、民族教育管理办公室副主任、内派教师、班主任。主任与副主任也可用简称。所有职务均不授予额外权限。
- 头像留空时取姓名首字，可填一至两个汉字、字母、数字或已放入正式服务器 `data/avatars/` 的照片文件名。仅接受 jpg、jpeg、png、webp，文件名需为汉字、字母、数字、下划线或短横线，禁止路径和符号链接。照片由学校审核和维护。
- 授权老师用下方 profiles 命令及八列模板整体替换姓名、职务和头像，空职务或头像会清除原值。角色、年级、班级、管理权限须与原记录一致。学生不能修改姓名和头像。停用保留历史，本版不含调班、毕业归档或账号永久删除。
- 发布时固定收件名单，不自动补发。问卷为实名，每人每项只交一次。长文为纯文本，至多 10 万字符。截止时间按北京时间。每篇最多 9 个附件。
- 图片支持 JPEG、PNG、WebP，单张至多 10 MiB、2000 万像素，转为 JPEG，最长边 2200 像素。MP4 上限 50 MiB。要启用转码和视频封面，请在服务器安装 FFmpeg、ffprobe，确保可用 libx264 和 AAC 编码器。

### 在电脑上使用八列名单

在项目目录用 UTF-8 保存如上格式的文件，先启动本机演示服务。用项目虚拟环境的 Python 运行下列命令，按提示输入管理员密码。在 Windows 下可将 python 换成 `.venv\Scripts\python.exe`。正式站点换为学校实际 HTTPS 地址。

```sh
python roster.py http://127.0.0.1:3000 admin roster.csv --import-to passwords.csv
python roster.py http://127.0.0.1:3000 admin updated.csv --profiles
```

第一条新建账号，只写入新文件。第二条更新已有账号。只在受控目录存放名单及临时密码文件，逐人交付后删除凭据。不要将这些 CSV 上传到 Git。

## 开发和测试

FastAPI + SQLite WAL，数据库和媒体文件保存在静态目录以外。启动时建表。写入请求需要 X-HLY 请求头值为 1，除媒体原始字节外使用 JSON。业务接口以 /api 为前缀。使用同源 Cookie 会话。前端通过 web/app.js 调用，测试用例中有请求实例。

| 模块 | 关键接口 |
|---|---|
| 认证 | POST /login、/logout、/password，GET /me、/me/avatar，POST /me/duty、/recovery |
| 账号 | GET /accounts，POST /accounts/import、/accounts/profiles、/accounts/batch、/accounts/{uid}/reset、/accounts/{uid}/status |
| 名单 | GET /groups、/students、/teachers，POST /audience |
| 发布 | GET /home，GET、POST /posts，GET、PATCH、DELETE /posts/{id}，GET /posts/{id}/results、/posts/{id}/statistics |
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

本次整合的验收结果、已知限制见[整合与验收报告](INTEGRATION.md)；环境变量、平板最小前置条件以及以后打 exe/apk 的路线见[打包与最小前置条件](PACKAGING.md)。

测试使用独立临时数据库。桌面检查需要先在默认端口运行本机演示服务，使用默认演示账号。开发时不要把数据库、媒体、账号表、私钥、临时密码或运行日志加入版本库。

可选联调用 `python tests/services.py` 启动只绑定本机的临时 MinIO 和 ntfy 测试容器，需要 Docker 及脚本指定的镜像。测试镜像仅用于开发。

ECharts 和 PDF.js 已打包到 `assets/dist/`。重建资源时使用 Node.js 22.13 或更高的受支持版本，在项目根目录先运行 `npm ci --prefix assets`，再分别运行 `npm run build --prefix assets` 和 `npm run build:pdf --prefix assets`。第三方许可随资源分发。
