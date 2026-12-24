# 红柳云（-jszxxjb-）迭代工作留痕

- **日期**：2026-12-24
- **分支**：`feat/frontend-redesign`（不动 `main` 与 `README.md`）
- **目标设备**：华为擎云 C5e 平板（WebView APK）+ 桌面端/手机浏览器，保持 `>=30fps`、零 `backdrop-filter`、零 `fadeUp`。

## 本轮需求清单（来源：5 张手写便签 + 用户确认）
1. **移除游客功能（前后端彻底清除）**：删去 `publishing.py` 中的 `/api/guest/news`、`/api/guest/news/{pid}`、`/api/guest/news/{pid}/media/{ident}`，前端无游客入口。
2. **副标题与关于页文案**：
   - 侧栏副标题：`金山中学 · 新疆籍` → `上海市金山中学`
   - 关于页：`Smart Student Management System` → `v1.3`
   - 软件名「红柳云」暂不修改（周五再议）
3. **填报/问卷入口合并**：保留单一「发布填报」入口（去掉重复的「创建问卷」按钮），旧 `survey` 数据仍兼容查看与统计。
4. **5 套主题与新疆风光背景联动**：
   - 红：金山绛红（保持现有天山远山背景不动）
   - 蓝：赛里木蓝（赛里木湖航拍全景：湖面 + 远山）+ 微冷湖蓝层次底色
   - 紫：薰衣草紫（大片薰衣草田）+ 淡雾紫层次底色
   - 黄：秋日胡杨（塔里木河四周金黄胡杨林）+ 暖杏沙金层次底色
   - 绿：夏日草原（那拉提草原夏日：前景草原/蒙古包 + 后景雪山）+ 清浅草雾层次底色
5. **天气与穿衣建议 + 放大首页「你好」横幅**：
   - 接入免费公网天气 API（Open-Meteo，上海金山 `30.74, 121.34`，免 Key），带 `localStorage` 缓存与离线演示兜底。
   - 登录页左侧简介文字处展示今日天气与穿衣建议条。
   - 首页放大「你好」横幅窗口，左侧为天气入口（点击展开一周天气预报与详情），右侧为问候与穿衣建议。
6. **账号管理「批量设置职位」**：支持勾选多名账号后批量设置所属部门与职务，含后端 `/api/accounts/batch` 逻辑扩展与权限校验。
7. **额度分配策略**：优先使用网页版 Gemini（快速模型）产出组件代码草稿，Agy 负责集成、审校、生图/验证与演示包同步。

## 过程记录
- [18:05] 完成代码盘点（`publishing.py`、`accounts.py`、`web/style.css`、`web/app.js`、`web/theme.js`、`web/about.css`）。
- [进行中] 派发网页版 Gemini（快速模型）起草天气与穿衣建议模块；并行生成 4 套新疆风光全景背景图。

## 执行结果（2026-12-24 18:16）
- **分支管理**：
  - `git fetch --all --prune` 拉取远端 `origin/main`（`63ae57a`），快进/合并至 `feat/frontend-redesign`（合并提交 `c57c546`，仅 `media.py` 1 处换行格式冲突，已按格式化版本解决）。
  - 主线 `main` 和 `README.md` **完全未动**。
- **网页版 Gemini 协作留痕**：
  - 会话：`https://gemini.google.com/app/f4eea2b64f305a74`（模型：**日常帮助 / Helium**）
  - 产出：`window.HLY_WEATHER` 纯原生 JS 模块（Open-Meteo 免 Key 实时天气、30 分钟 `localStorage` 缓存、离线/失败兜底示例、WMO 中文映射、校园穿衣建议），已审校落盘至 `web/weather.js`。
- **背景图素材生成与压制**（Nano Banana → `1344×367` PNG，顶部 28% 透明渐隐融合，明/暗双态）：
  - `theme-sayram-{light,dark}.png`（赛里木蓝 — 赛里木湖航拍全景）
  - `theme-lavender-{light,dark}.png`（薰衣草紫 — 伊犁薰衣草田）
  - `theme-poplar-{light,dark}.png`（秋日胡杨 — 塔里木河金黄胡杨林）
  - `theme-grassland-{light,dark}.png`（夏日草原 — 那拉提草原、蒙古包 + 雪山）
  - 金山绛红保持原有 `mountains-{light,dark}.png` 原貌不动。
- **后端改动**：
  - `publishing.py`：移除 `PUBLIC_NEWS` 及 3 个 `/api/guest/news*` 游客资讯接口（-42 行）。
  - `tests/test_school.py`：将游客接口断言改为验证返回 `404`。
  - `accounts.py`：合并自 `origin/main` 的 `v1.3` 已自带 `POST /api/accounts/batch`（`action="duties"`）学生批量职务接口，无需重复造轮子。
  - `python -m py_compile publishing.py accounts.py media.py tests/test_school.py` 通过。
- **前端改动**：
  - `web/app.js`、`web/index.html`、`web/style.css`、`web/about.css`：
    - 侧栏副标题改为 `上海市金山中学`；登录页副标题统一为 `新疆籍学生智慧管理系统`。
    - 关于页删去英文副标题，改为 `v1.3` 徽章。
    - 合并重复「创建问卷」按钮，统一保留「发布填报」。
    - 接入 `web/weather.js`，登录页加入天气+穿衣条，首页「你好」横幅放大并按草图左右分区（左侧天气入口可展开一周天气弹窗，右侧问候+穿衣建议）。
    - 账号管理批量栏接入「批量设置职位」按钮与多选弹窗（对接 `/api/accounts/batch` `action="duties"`）。
    - 5 套主题补齐底色层次微变与对应新疆风光底部背景图（零 `backdrop-filter`、零 `fadeUp`）。
  - `node --check web/weather.js web/app.js web/theme.js` 全部通过。
- **演示包与端到端验证**：
  - 已通过 `build_demo_bundle.py` 重建并同步至 `C:\Users\Administrator\Desktop\红柳云-前端演示U盘包\`。
  - 无头 Edge CDP 端到端测试 (`verify_v13_round.mjs`)：**`ERRORS: 0`**，登录天气条、侧栏副标题、放大横幅、合并快捷入口、7 日天气弹窗、关于页 `v1.3`、批量设置职位按钮全部验证通过。
  - 截图目录：`C:\Users\Administrator\.gemini\antigravity\brain\5ebbb39e-6ab1-47ed-827c-8fbd0d208182\scratch\demo_shots_v3\`。

## 补充迭代（2026-12-24 18:40）
- **首页「晚上好 / 你好」横幅加大与防裁切**：
  - `.hero-banner` 增加 `flex-shrink: 0`，避免在 flex 容器中被压缩导致顶部日期/节气行被裁切。
  - `.hero-banner.hero-split` 扩至 `min-height: 212px; padding: 30px 32px; gap: 24px;`，左侧天气栏加宽至 `136–160px`，右侧金山中学水彩钟楼放大至 `min(62%, 560px)`，画面更舒展。
- **Open-Meteo 天气延迟与占用实测**：
  - 3 次冷请求延迟：`745.5 ms`、`587.1 ms`、`607.5 ms`，平均 **`646.7 ms`**（命中 30 分钟 `localStorage` 缓存后 `< 1 ms`、零网络请求）。
  - 单次流量：gzip **`459 B`**，原始 JSON **`933 B`**；`localStorage["hly_weather_v1"]` 约 `1 KB`；`weather.js` 源码约 `5.2 KB`，无定时轮询。
- **传统节日 + 校园节点 + 新疆特色节日祝福**：
  - 在 `getAmbientMood()` 新增 `SPECIAL_FESTIVALS`（2026–2029 公历对照表）及固定日期节点，涵盖：**肉孜节（开斋节）、古尔邦节（宰牲节）、诺鲁孜节**，以及**除夕、春节、元宵、妇女节、劳动节、青年节、端午、高考加油、开学季、教师节、中秋、国庆、重阳、冬至、元旦、期末季**。

## 真机适配（2026-12-24 18:58）
- **目标真机**：华为擎云 C5e（`BZH5-W00`）、**HarmonyOS 3.0.0**、**Kirin 710A**、`8.0 GB` RAM、`128 GB` 存储、**`1920×1200`（16:10）**。
- **HarmonyOS 3.0.0 旧版 WebView 兼容修复**：
  - `.choice-pill` 增加 JS 类名同步（`syncChoicePills()` + 全局 `change` 委托），解决旧 WebView 不支持 `:has(input:checked)` 导致发布对象/反馈老师点选无高亮的问题。
  - `.net-bar.is-offline` / `.is-slow` / `.is-queue` 在 `color-mix()` 前补全 `rgba(...)` 边框回退。
  - `.lightbox img` 在 `max-height: 86dvh` 前补全 `86vh` 回退；移除 `.table-wrapper` 上无用的 `container-type: inline-size`。
- **Kirin 710A 内存与预加载优化**：
  - `preloadThemeAssets(includeAll)` 改为两阶段：首屏仅预解码当前主题明/暗双态 + 钟楼明/暗双态（4 张），进入设置页后再静默预解码其余 4 套主题。
- **多端演示台升级**：`点我打开-C5e与手机端演示.html` 标注 `BZH5-W00 1920×1200`，并新增 `C5e 紧凑 (960×600 @ 2.0x)` 档位（同步至桌面 `红柳云-前端演示U盘包`）。

## 前后端整合（2026-12-24 晚，整合目录 红柳云-整合版）
- 未改动 GitHub；在本地新建整合目录，以 `feat/frontend-redesign` 为基线合入 `main` 全部后端模块，排除 `.venv`、`__pycache__`、`demo-data` 等运行产物。
- 天气改为服务端同源代理：新增 `weather.py`（`GET /api/weather`，Open-Meteo，30 分钟缓存、60 秒失败冷却、刷新失败返回旧数据、不可用 503），`web/weather.js` 改请求 `/api/weather`。修复原浏览器直连外网被 CSP 拦截、页面始终走离线演示数据的问题。
- 启动脚本：`start-web.cmd` 不再写死 `py -3.12`，改为探测 3.12/3.13/3.14/3/python（要求 ≥3.12）、校验已有 `.venv`、优先 `runtime\python.exe`；`start-web.command` 同步。解决“No suitable Python runtime found”。
- 恢复 `go:create/survey` 入口（首页快捷项 + 工具页）：feat 改版曾按“合并入口”删掉，但手机验收用例、手机演示台和后端问卷能力仍依赖该入口。
- 测试工具：新增 `tests/browser.py`（HLY_BROWSER → chromium/Edge/Chrome）；视频用例临时目录改到项目 `.tmp/`（本机系统 TEMP 对 FFmpeg 不可写）；新增 `tests/test_weather.py`。
- 验收（Python 3.14.7 + Edge）：`unittest discover` 39 个用例全部通过；`tests/desktop.py`、`tests/phone.py` 通过；`/api/weather` 实测 200 并返回实时数据，页面天气条/7 天预报正常且无 CSP 报错。
- 新增文档：`INTEGRATION.md`（整合与验收报告）、`PACKAGING.md`（环境变量、最小前置条件、exe/apk 打包路线，本次未打包）。

## 整合修订（2026-12-24 深夜）
- **创建入口合并**：首页快捷项与工具页只保留一个「发布填报/问卷」按钮，统一走 `go:create/form`；移除单独的“创建问卷”按钮，新建表单标题改为“发布填报/问卷”。后端 `form`/`survey` 类型和旧问卷数据的展示、明细、统计保持兼容；`tests/phone.py` 改为走合并入口创建问卷。此前“恢复 `go:create/survey` 入口”的条目被本次取代。
- **恢复灰色水墨山背景**：用 `main` 分支的 `web/mountains-light.png`、`web/mountains-dark.png` 覆盖 feat 的酒红色版本（其余主题图未动）。
- **天气支持设备定位与直连兜底**：
  - `weather.py` 的 `GET /api/weather` 支持 `?lat=&lon=`，按坐标缓存（最多 32 个位置，30 分钟成功缓存、60 秒失败冷却、刷新失败返回旧数据、完全不可用 503）；`HLY_WEATHER_LAT`/`HLY_WEATHER_LON` 仅作无定位时的默认坐标。
  - `web/weather.js` 优先读取 `localStorage` 缓存，其次浏览器定位（`navigator.geolocation`，超时/拒绝回退上海金山），先请求同源 `/api/weather?lat=&lon=`，失败后直连 `https://api.open-meteo.com/v1/forecast`，仍失败用离线演示数据；页面位置标注“当前位置”或“上海金山”。
  - `main.py` CSP 增加 `connect-src 'self' https://api.open-meteo.com`。
- **测试与验收**：`tests/test_weather.py` 扩为 7 个用例；`unittest discover` 42 个用例全部通过；`tests/desktop.py`、`tests/phone.py` 通过；Edge 实测定位授权（北京）显示当前位置实时天气、弹窗 7 天预报正常、工具页只有一个“发布填报/问卷”按钮且无页面报错；拦截 `/api/weather` 后直连 Open-Meteo 模拟响应成功。
- **版本**：本版标记为 v1.4（`main.py` 服务版本、关于页徽章、天气请求 UA、`CHANGELOG.md` 新增 v1.4 条目）。

## 免安装便携包与首次运行自动下载（2026-12-24 深夜）
- 新增 `tools/build_portable.py`：下载 Python 3.12.10 embeddable 到 `runtime/`，写 `python312._pth`（含 `python312.zip`、`.`、`..`、`Lib\site-packages`、`import site`，否则项目模块无法导入），用 pip 交叉安装 `requirements.txt`（win_amd64/cp312）到 `runtime/Lib/site-packages`，校验导入、清理 `__pycache__`/`.pyc`。
- 产物：`dist/红柳云-便携版-v1.4.zip`（34.4 MiB，完整包，解压根目录 `红柳云-便携版-v1.4`，内含 runtime、源码、web、assets、deploy 与文档）；`dist/红柳云-runtime-win64-py312.zip`（24.4 MiB，zip 根部即 python.exe，供首次运行下载）。`dist/`、`runtime/` 已加入 `.gitignore`。
- 首次下载解压后修复：`ModuleNotFoundError: No module named 'admin_store'` —— embeddable Python 的 `._pth` 会关闭 sys.path 自动添加脚本目录，加入 `..` 后解决。
- 干净环境验证：解压便携包，清空 Python 相关 PATH（仅 `C:\Windows\System32;C:\Windows`），`cmd /c start-web.cmd` 启动成功（随机端口），`/api/config`、`/api/weather`、教师登录、`/api/me` 冒烟通过；`runtime/python.exe -B -m unittest discover -s tests -p "test_api.py" -q` 12 个接口用例通过（24.3s）。
- `start-web.cmd`（CRLF）：存在 `runtime\python.exe` 直接启动；否则复用 `.venv` 或本机 Python 3.12+；都没有时用 PowerShell（`Invoke-WebRequest` + `System.IO.Compression.ZipFile::ExtractToDirectory`）下载约 24 MiB runtime zip 到 `runtime/` 后启动，下载失败给中文提示；下载地址可用 `HLY_RUNTIME_URL` 覆盖，默认指向 GitHub Release `v1.4-portable` 的 `Hongliuyun-Runtime-win64-py312.zip`。
- 发布：`release/v1.4` 分支推送源码/构建脚本/文档；GitHub Release `v1.4-portable` 上传 `Hongliuyun-Portable-v1.4.zip`、`Hongliuyun-Runtime-win64-py312.zip`，不向 git 仓库写二进制。首次自动下载用本地镜像 + 正式 Release 地址各验证一次。

## 便携启动更新

以 c42b3dc 为基线重建。保留独立运行时原始 ZIP。增加本地包优先、校验、临时目录解压、下载回退及镜像支持。避免自动删除已有的 runtime 或 .venv。

- Windows 启动时显式启用 Python UTF-8 模式，避免非中文系统重定向终端输出时报编码错误。

## 新疆特色主题重绘、节日开场语与装饰开关（2026-12-24 晚，feat/frontend-redesign）
- **特殊节假日开场欢迎语**（文案由网页版 Gemini `日常帮助 · Helium` 起草）：新增 `FESTIVAL_GREETINGS` 映射，春节/元宵/肉孜节/古尔邦节/诺鲁孜节/元旦/端午/中秋/国庆/教师节/重阳/开学季/高考/期末等节日自动替换首页 `h1` 问候前缀（如 `春节快乐，lxh`），关闭“节气与昼夜寄语”开关时回退为常规时段问候。
- **4 套新疆主题底图重绘**（Google Nano Banana 生成，明暗双版 `1344×367` PNG，天空透明渐隐去灰雾）：
  - **赛里木蓝**：岸边视角 + 花岗岩刻字石碑「赛里木湖」+ 野花草地与碎石岸线 + 天山雪峰（左移避开登录卡左下角遮挡）。
  - **薰衣草紫**：伊犁霍城薰衣草花海 + 木栈道 + 风车木栅栏 + 远山（左移避免遮挡）。
  - **秋日胡杨**：塔里木河金黄胡杨林 + 木桥倒影 + 远方沙丘（保留完整树梢 `y0=326`）。
  - **夏日草原**：那拉提草原 + 哈萨克毡房 + 骏马羊群 + 云杉雪山。
  - 金山绛红继续保留 v1.4 灰色水墨山底图。
- **设置页「装饰开关」文案与弹窗同步**：`背景远山装饰` → `装饰开关`，副说明改为 `在全站页面底部展示淡淡的新疆风景`，切换 toast 改为 `已开启底部新疆风景装饰` / `已隐藏底部新疆风景装饰`。
- **主题简介卡片**（文案由网页版 Gemini 起草）：主题色块下方新增 `#theme-desc-box`（切换主题即时更新），覆盖全部 5 套主题。
- **校验与同步**：`node --check web/app.js` 通过；桌面 `红柳云-前端演示U盘包` 已同步；无头 Edge 实拍校验浅/深色首页春节问候、设置页切换简介与 toast、登录页 4 套新底图构图均无报错（`ERRORS: 0`）。
