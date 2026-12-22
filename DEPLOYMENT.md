# 红柳云 · 校园局域网与 C5E APK 实施方案

## 1. 先在校内浏览器试点

第一阶段在一台校内服务器部署网页、API 和数据存储。学生与教师使用同一套页面，权限由后端判断。先用虚构数据完成跨网段验证，再将同一校内网址装入 Android WebView。这样表单、通知和页面修复可以随服务器更新，减少平板重新安装次数。当前仓库提供第一阶段应用代码及手机浏览器模拟器，未生成 Android 工程或 APK，未接入学校网络。

建议线路如下。所有地址均为占位示例，实际网段、域名和证书由校方网管分配。

```text
C5E / 教师电脑
  │ 校园 Wi-Fi，校园 DNS 将 hly.school.example 解析到 10.20.30.15
  │ TCP 443，HTTPS
  ▼
校内应用服务器 10.20.30.15
  ├─ Nginx 终止 TLS，校验域名，限制请求大小和频率
  └─ 127.0.0.1:3000 → FastAPI → 本机受限目录 data/
                               ├─ school.sqlite3
                               └─ media/
```

- DNS 采用学校持有的域名下的内部记录。不要把示例域名或 IP 原样编入 APK。由 DHCP 下发校内 DNS，校准终端与服务器时间。学生无线网和教师网只允许访问该服务器 TCP 443，管理端口限运维网段，禁止公网映射，不对学生开放 3000 端口或数据库。访客网默认不通。
- 服务器证书的域名必须匹配。可用学校已有受信任证书，或由校内 CA 签发。后者需要在校方设备管理平台分发信任配置，并针对应用域名配置 Android Network Security Config，验证 WebView 信任链。只分发 CA 公钥证书，私钥不进 APK。证书过期或不可信时应阻止登录。
- 学生端、教师端全程同源访问 / 和 /api，无第三方字体、脚本、地图或统计服务。局域网正常但互联网中断时仍能使用，前提是安装包、依赖、DNS、证书和时钟已经就绪。离开校园网后不支持在线操作。不要为离线模式在平板长期保存学生资料。
- 学校若要求管理员仅能在办公网登录，应额外在服务端对管理员身份和来源网段联合校验，或接入校方统一认证。仅隐藏按钮或仅限制某一条管理接口都不充分。此项尚未实现。

## 2. 服务器与账号初始化

建议起步配置为 4 核、8 GB 内存、SSD，按视频用量扩容。这是试点估算，没有经过全校并发压测。用独立低权限服务账号部署，目录只允许运维和服务账号读取。示例工作目录为 /srv/hongliuyun。源代码可只读，预建 data/ 并将写权限授予服务账号。依赖可在同系统架构的联网构建机下载为受审核的离线 wheel 包后导入校内。

```sh
cd /srv/hongliuyun
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python main.py --init-admin
.venv/bin/python main.py --host 127.0.0.1 --port 3000
```

第四条命令交互设置唯一初始 admin 的口令。运行服务时不要传 --demo。正式会话 Cookie 仅走 HTTPS，本地明文端口只给反向代理使用。由 systemd 等进程管理器保存最后一行启动命令、工作目录、服务账号与失败重启策略。演示库 demo-data/ 不迁移到正式环境。

Nginx 虚拟主机示例（替换证书路径和域名后，用 nginx -t 在校内校验）。设置独立的默认虚拟主机拒绝未知 Host。

```nginx
server {
    listen 443 ssl;
    server_name hly.school.example;
    ssl_certificate     /etc/nginx/tls/hly-fullchain.pem;
    ssl_certificate_key /etc/nginx/tls/hly-key.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 50m;
    access_log off;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_read_timeout 120s;
        proxy_request_buffering on;
    }
}
```

服务默认忽略转发头，在此代理后 IP 维度的失败次数会合并计算。试点需按校内出口、设备数量实测调整，建议由入口代理按真实来源做限流，再仅信任本机代理转发的地址。请勿直接信任客户端提供的地址头。长批次生成密码时注意检查代理超时。正式运行前补齐监控、磁盘告警和当班联系人。

先确认 /api/config 返回 {"demo":false}。管理员用 HTTPS 登录，先导入一名限定班级的测试教师和两名不同班级的虚拟学生。按 README 演练，特别核对其他班级无法读取附件与答案。

## 3. 安全边界和数据管理

- 已实现参数化 SQL。用户名通过绑定参数查询，密码在服务端以独立盐和 scrypt 验证，角色由数据库决定。会话使用随机令牌，数据库只存令牌摘要，八小时过期。正式 Cookie 使用 HttpOnly、Secure、SameSite=Strict。写请求校验自定义头，不开放跨域调用。登录失败按账号和来源限频，账号停用、重置和本人改密都会注销原会话。
- 批量导入、启停与重置以数据库事务执行。管理员不能通过导入新增管理员。教师管理权限可影响学生密码，按最小范围授予。管理和发布动作记录在 audit 表。生产前需完善审计查询、导入明细、权限复核、数据更正与删除、毕业归档和账号恢复流程。
- 问卷与反馈为实名。只收集必要的账号、显示名、年级和班级，避免采集民族、身份证号、健康和家庭情况等敏感字段。不得在演示中输入真实学生资料。校方上线前应完成未成年人个人信息保护评估、告知和适用的授权手续，明确保管期限及访问责任。临时密码表仅限受控设备使用，逐人交付后安全删除。
- 文件按所有者和收件名单授权访问。图片重新编码。MP4 只做基本容器检查，未做恶意文件扫描、编解码适配或自动转码。正式上线前增加隔离扫描、配额、过期清理和备份检查。每晚低峰暂停写入，用 SQLite 在线备份接口保存数据库，并同步媒体目录。备份加密、访问隔离并定期恢复演练。不要只复制运行中的 sqlite3 主文件而遗漏 WAL。
- 服务端分页、SQLite WAL、收件索引、已读计数、图片缩放和视频 Range 已实现。试点先测同时登录、集体提交、播放视频时的响应分位数、内存、锁等待和无线带宽。出现明显写锁等待或需高可用时再迁移 PostgreSQL、媒体存储和任务队列。当前没有性能承诺或独立安全审计结论。

## 4. 第二阶段编译与签发 APK

1. **核对设备**。抽一台学校授权的 C5E，记录实际 Android API、Android System WebView 版本、屏幕密度、横竖屏策略、证书策略、可用存储和校方 MDM 安装规则。不能仅凭 C5E 型号指定最低版本。浏览器先验证页面脚本、中文输入、文件选择、H.264/AAC 播放和 Range 拖动。
2. **建立 Android 工程**。用 Android Studio、Kotlin、AndroidX WebKit 和 Gradle Wrapper，锁定相互兼容的 JDK、AGP 与 SDK。按实测 API 设 minSdk，按学校要求选 targetSdk。建议独立测试和正式构建变体，正式包仅访问学校确认的 HTTPS 主机，默认只申请 INTERNET 权限。
3. **约束 WebView**。允许本站所需 JavaScript，禁止明文流量、混合内容、任意外链跳转、本地文件读取和不必要的 JS 原生桥。校验证书失败立即取消。使用系统文件选择器限制图片、MP4 与 CSV，处理安全下载、返回键、键盘遮挡和旋转恢复。学生共用设备退出时清理敏感缓存和会话。不把密码、管理员密钥或数据库置于客户端。
4. **签名与加固**。学校保管 Release 签名密钥和加密备份，签名凭据由受控构建系统提供。正式包关闭调试与 WebView 调试，禁用应用数据备份，启用 R8 压缩混淆和资源裁剪。混淆只能增加逆向成本。即使客户端被修改，身份、收件范围、管理权限和反馈频率仍须由服务器校验。
5. **编译和核验**。下列命令在未来 Android 工程中运行，前提是已配置 Release 签名和 Android Build Tools。当前后端目录尚无 Gradle 工程。

```sh
./gradlew clean test lint assembleRelease
apksigner verify --verbose --print-certs app/build/outputs/apk/release/app-release.apk
sha256sum app/build/outputs/apk/release/app-release.apk
```

6. **校内灰度**。登记包名、versionCode、签名证书指纹和文件校验值。通过学校批准的 MDM 先分发到测试设备，完成断网恢复、证书更新、退出后换人、跨班拒绝、重复提交、批量停用、视频播放和覆盖升级验收。再按班级扩展。保留上一版源码与签名，必要时用相同签名和更高版本号重发已验证版本。

## 5. 上线前由学校确认

| 项目 | 验收证据 |
|---|---|
| 网络 | 学生网和教师网 DNS 解析正确，443 可用，访客网与公网无法访问 |
| 证书 | C5E 和教师电脑信任证书，错误证书会被拒绝，明确续期责任人 |
| 账号 | 管理员名单、教师范围与临时密码交付方式经复核 |
| 设备 | 真机版本与 WebView 基线已登记，MDM 可安装、升级并撤回 |
| 数据 | 虚构数据试点通过，完成保护评估、备份恢复与容量测试 |

以上网络配置、设备策略和编译步骤需要校方现场执行验证。本次只在开发环境完成后端和浏览器模拟检查。
