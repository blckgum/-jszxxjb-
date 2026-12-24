# 红柳云 Web 对接说明

本版合入 `feat/frontend-redesign` 的 `b18d18c`，维护同学的登录页、首页、主题和图表实现。关于页从设置进入 `#settings/about`，旧 `#about` 链接补齐设置层级。样式仅在关于页加载。前端其余功能未另行改版。

## 已有页面对应的接口

- 使用同源 `/api` 和 HttpOnly Cookie。写请求带 `X-HLY: 1`。以 JSON 传参，附件发送文件原始字节。错误详情取 detail。正式环境用 HTTPS。
- 登录和本人资料返回 role、department、titles、perms、manager、must_change 等字段。新账号和重置密码后强制首次改密。学生职务不授予管理、审核或发布权限。教师的管理范围和发布范围由后端校验。
- 创建账号 `POST /api/accounts`，修改 `PATCH /api/accounts/{id}`。单独分配权限时须留意教师的年级、班级和 publish_scope。已存在的账号不能直接切换角色。批量导入、启停与重置见 README。
- `PATCH /api/posts/{id}` 上传 title、subtitle、body 和附件 ID 数组 add_media、remove_media。问卷和填报已有提交后不得换题。通知、资讯更新会重新标记未读。`DELETE /api/posts/{id}` 撤回，作者和获授权的审核人员可操作。可传 revision 做版本冲突检查，冲突返回 409。删除时将 revision 放在查询参数。
- 审核用 `GET /api/moderation/items` 和 `POST /api/moderation/posts/{id}/review`。驳回后不向学生及游客提供正文和附件。撤回反馈或回复不会解除每小时一次的限制。授权审核员可查询反馈，校方上线前需核定人员及隐私告知。

## 已提供接口，待前端接入

| 功能 | 接口及规则 |
|---|---|
| 游客只读 | GET /api/guest/news，每页 20 条，支持 before。详情为 /api/guest/news/{id}，附件在该路径后加 /media/{ident}。仅全校范围发布且明确标记 public 为 true 的已通过资讯可见，旧内容默认私密 |
| 职务和资料 | GET /api/me 返回以竖线分隔的 duties 和当前 duty。POST /api/me/duty 传 duty。GET /api/me/avatar 读取本人照片。POST /api/accounts/profiles 接收八列 CSV |
| 忘记密码 | POST /api/recovery 传 username。返回统一结果，管理人员查看账号列表的 recovery_at，线下核实再重置 |
| 即时更新 | 同源 WebSocket /api/live 发送 ready、heartbeat、refresh。收到 refresh 后重新调用业务接口，避免覆盖草稿。4401 表示会话失效 |
| 设备提醒 | GET /api/push 获取配置状态，POST /api/push 传 enabled 布尔值。仅学校配置私有 ntfy 后可用 |
| 统计 | GET /api/posts/{id}/statistics 返回发布者的总人数、已读、提交及选择题统计。ES 模块 /plugins/charts.min.js 提供 ECharts 的 init、dispose 和 getInstanceByDom |
| 视频 | 附件 poster 为真时，登录用户用 /api/media/{ident}/poster，游客用公开附件地址加 ?poster=true |

本地开发只访问当前站点。不要将 127.0.0.1 写死到共享部署的前端。头像、阅读明细、填报答案和临时密码不应存入公共缓存。

## 批量职务和附件联调

多选学生后调用 POST /api/accounts/batch，沿用 X-HLY 请求头和会话。

```json
{"action":"duties","ids":[12,13],"duties":["班长","部长"]}
```

一次最多 100 个账号，整批替换职务。可选班长、主席、副主席、部长、副部长。空数组清空，单项自动选中，多项保留仍有效的原选择，否则等待学生通过 POST /api/me/duty 选择。混入非学生或越权账号时整批撤销。权限和密码不变。成功后刷新名单。

附件上传沿用 POST /api/media 原始字节，支持 application/pdf、text/plain、text/csv（文本 UTF-8），每个最多 10 MiB。PDF 使用同源 PDF.js 分页预览和 Range，文本和 CSV 直接下载。Office 文档可先转 PDF。格式检查不能代替恶意文件扫描。

## 定时发布和 Excel

- `POST /api/scheduled-posts` 使用普通发布请求加上 `publish_at`（Unix 秒）。`GET /api/scheduled-posts` 列出本人任务，`DELETE /api/scheduled-posts/{id}` 可取消待发布任务或移除失败记录。
- `POST /api/accounts/xlsx/preview` 读取 XLSX 原始字节，返回标准 CSV 文本供预检。实际导入仍由 `POST /api/accounts/import` 校验并创建账号。
- `GET /api/accounts/xlsx/template` 下载空模板，`GET /api/accounts/xlsx/export` 下载当前管理范围的学生与教师名录。收件结果使用 `GET /api/posts/{id}/results.xlsx`，沿用详情页的查看汇总权限。
