# 红柳云

上海市金山中学新疆学生智慧管理系统 · 后端与手机浏览器试用版

## 在自己的电脑上运行

推荐 Python 3.12 与新版 Chrome。进入解压后的项目目录，在终端执行以下命令。Windows 可将 python 换成 py -3.12，macOS 或 Linux 可用 python3.12。

```sh
python -m venv .venv
```

Windows PowerShell

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py --demo
```

macOS 或 Linux

```sh
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python main.py --demo
```

同一台电脑打开 [手机模拟器](http://127.0.0.1:3000/phone)，或打开[自适应页面](http://127.0.0.1:3000/)。用 Ctrl+C 停止。手机模拟器基于浏览器视口，无法模拟安卓系统或特定硬件。建议电脑端使用，可切换 360、390、430 三种宽度。

**只在隔离的演示环境运行 --demo。** 教师、学生、管理员均可一键体验。对应账号为 teacher、student、admin，另有高一 1 班普通教师 teacher2。仅演示库使用公开口令 DemoOnly2026。修改演示密码后需手动登录。演示库保存在 demo-data/，不要输入真实个人信息。正式模式使用独立空目录 data/，不创建样例账号，见[校内部署与 APK 方案](DEPLOYMENT.md)。

## 五分钟验收

1. 教师端创建问卷，填写标题、题目和选项。在发布对象中选择高一 1 班，确认人数并发布。教师只能查看本人发布的内容和结果。
2. 学生端点待填项目，提交后查看已提交状态。点通知或反馈进入详情消除未读。反馈页可选接收人并实名提交。所有接收人共用每名学生滚动 3600 秒一次的限额。选择陈老师后可切回 teacher 回复。
3. 教师端点最近发布中的问卷，查看收件明细和个人回答。针对反馈的回复只发给原学生。教师另行发布的反馈按其所选收件人分发。
4. 管理员端进入账号管理，下载模板，替换示例行，以 UTF-8 CSV 保存并导入。可跨页勾选账号，批量启用、停用、重置密码。每批最多 100 人。临时密码只在成功时返回一次，逐人分发后删除临时文件。新账号首次改密后必须重新登录。右上角头像可改密或退出。

## CSV 规则

```csv
账号,姓名,角色,年级,班级,可管理学生账号
s001,示例学生,学生,高一,1班,否
t001,示例老师,教师,高一,1班,否
```

- 账号 3–40 位，首位为英文或数字，后续还可用点、下划线、短横线。重复账号整批拒绝。学生必须填写年级和班级。
- 仅管理员可导入教师。教师年级和班级都空表示全校，只有年级表示全年级，二者都有表示指定班级。最后一列为“是”时授予范围内学生账号管理权限，包含重置密码，仅授予获批人员。禁止通过导入创建管理员。
- 本版未提供修改既有账号姓名、调班、毕业归档或永久删除。停用保留历史。重新导入不会覆盖旧账号。发布时固定收件名单，无自动补发。问卷为实名，每人每项只交一次。
- 图片支持 JPEG、PNG、WebP，单张至多 10 MiB、2000 万像素，转为 JPEG，最长边 2200 像素。MP4 至多 50 MiB，建议 H.264/AAC。每篇最多 9 个附件。长文为纯文本，至多 10 万字符。截止时间按北京时间。

## 开发和测试

FastAPI + SQLite WAL，数据库和媒体文件保存在静态目录以外。启动时建表。写入请求需要 X-HLY 请求头值为 1，除媒体原始字节外使用 JSON。业务接口以 /api 为前缀。使用同源 Cookie 会话。前端通过 web/app.js 调用，测试用例中有请求实例。

| 模块 | 关键接口 |
|---|---|
| 认证 | POST /login、/logout、/password，GET /me |
| 账号 | GET /accounts，POST /accounts/import、/accounts/batch、/accounts/{uid}/reset、/accounts/{uid}/status |
| 名单 | GET /groups、/students、/teachers，POST /audience |
| 发布 | GET /home，GET、POST /posts，GET /posts/{id}、/posts/{id}/results |
| 学生 | POST /posts/{id}/read、/posts/{id}/submit |
| 私人反馈 | GET、POST /messages，GET /messages/{id}，POST /messages/{id}/reply |
| 附件 | POST /media，GET /media/{id}，DELETE /media/{id} 仅限本人未发布文件 |

激活虚拟环境后执行。视频用例需要系统 FFmpeg 和 libx264，否则会跳过或无法生成样片。手机检查使用系统 chromium，缺少时先用 python -m playwright install chromium 安装浏览器。

```sh
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
python tests/phone.py
```

测试使用独立临时数据库。tests/phone.py 自动启动一次性本地服务，核对真实点击和数据回读。开发时不要把数据库、媒体、账号表、私钥、临时密码或运行日志加入版本库。
