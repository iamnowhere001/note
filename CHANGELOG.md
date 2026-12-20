# Changelog

本文件遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)；版本号遵循 SemVer（`0.x` 阶段次版本表里程碑，`protocol` 整数独立递增）。

## [Unreleased]

### Added

- **M6-08 数据小补：flomo 图片、回收站倒计时与按标签导出**：完成：flomo ZIP 导入解析相对路径/同名回退的图片并走现有图片处理管线随卡片写入（单卡最多 9 张，单张失败不丢卡片，预览显示将导入/未导入数量）；回收站显示 30 天到期倒计时（封顶 30 天）并把永久删除改为就地二次确认；标签页支持按当前范围「导出 Markdown」（Web 下载、桌面端 save_backup），文件名净化。\n构建：首屏 JS 162.3KB / CSS 13.6KB，pnpm verify、E2E 关键路径/无障碍/视觉快照与新视图冒烟通过；协议与 SQLite 迁移未改。
- **M6-06 冲突副本处理台：并排对比、选边或合并**：完成：新增冲突副本处理台 #/conflicts（并排对比、按行高亮差异、选左/选右/合并保存为新版本，处理后副本移入回收站可撤销）；侧栏仅有冲突对时显示数量入口，冲突 Toast 带「去处理」直达；选边/合并均先写本地库并后台同步。\n构建：首屏 JS 160.4KB / CSS 13.6KB，pnpm verify、E2E 关键路径/无障碍/视觉快照通过；服务端裁决、协议字段与 SQLite 迁移未改。
- **M6-05 每周回顾：确定性周报页**：完成：新增每周回顾页 #/weekly（侧栏独立入口）：按本地自然周（周一起）确定性聚合本周卡片数、活跃天数、7 天热力片段与活跃标签，并确定性抽 3 张本周卡片重读；空周显示空态，无连续天数惩罚。\n构建：首屏 JS 158.5KB / CSS 13.2KB，pnpm verify、E2E 视觉快照与无障碍/关键路径通过；服务端与 SQLite 迁移未改。
- **M6-04 主题视图：把一次搜索保存为侧栏入口**：完成：搜索浮层可「存为主题」（纯函数校验名称/查询/去重/上限）；主题存同步 settings.value.savedSearches（ADR-0011），侧栏仅有主题时显示分组与实时计数，支持重命名与删除撤销；#/topic/<id> 进入只读查询视图（MemoCard/MemoList readOnly，无编辑与写操作菜单）。抽离 SearchHighlighted、localSearch、syncStatusText 保持单文件 ≤400 行；服务端与 SQLite 迁移未改；pnpm verify 与 E2E 关键路径/无障碍/视觉快照通过。
- **M6-03 搜索记忆、拼音匹配、补全与排序**：完成：本地最近搜索（去重置顶/上限 8/一键清除）、拼音与首字母本地派生索引（public/pinyin.json 懒加载 + 常见多音字补充）、#标签与 has:/is:/after:/before: 字段补全、结果相关度/时间切换并记忆。\n构建：拼音表不占首屏资产，首屏 JS 153.9KB；服务端与 SQLite 迁移均未改。\n偏差：Foundation 单字转写只给一个读音，多音字用常见补充表覆盖（如 睡觉 shuijiao）。
- **M6-02 移动端 PWA 与分享目标**：完成：manifest/192·512 图标/Apple 元信息、手写 Service Worker 离线壳（构建注入版本与 sw-assets.json 预缓存清单）、GET share target 预填输入台、安装按钮与移动端安全区适配。\n构建：_headers 对 sw.js/sw-assets.json/manifest 设 no-cache；SW 仅生产态非 Tauri 注册。\n偏差：无新增依赖；deploy/ 静态产物将在收尾统一重生成。
- **M6-01 快捷小窗补图、剪贴板预填与自定义快捷键**：完成：小窗支持粘贴/拖入图片（队列携带 attachmentIds）、唤起预填剪贴板文本、桌面全局快捷键预设自定义与即时重注册。\n构建：@note/core 标记 sideEffects:false，去掉 Web/Worker 误打包的 zod，首屏 JS 降至 149.8KB。\n偏差：拖入图片需 capture 窗口 dragDropEnabled=false 改走 HTML5 drop；剪贴板读取用 macOS pbpaste，不新增依赖。
- **M5-07 收尾归位**：README 当前进度、ROADMAP M5 状态/待拍板项、docs/README 新文档登记（deploy/release/reports）一致；M5-01~07 逐卡收卡提交（M5-06 跨浏览器用例与 M5-05 合并、M5-04 含 package.json 脚本）；工作区干净，pnpm verify 全绿；真实账号实测/恢复演练/7 天网络观察与 Apple 签名/updater 列为待办
- **M5-01 真机实测冲刺**：新增 apps/worker/src/limits.test.ts 与 scripts/measure-limits.mjs（登录 3 语句、push(3) 22 语句/3 batch、pull(50) 4 语句、附件 PUT 5 语句）及 wrangler deploy --dry-run 通过；更新 docs/reports/M0.md 待填表与执行口径，7 天国内网络表见 docs/reports/M5.md；真实 Cloudflare 账号 CPU/恢复演练与 7 天观察待账号，LIMITS 暂保持 3/50
- **M5-06 跨浏览器与配额**：SqliteNoteStore 订阅 client.onStorageEvent→subscribeStorage 并新增 store-sqlite.test.ts；cross-browser E2E 随 M5-05 合并提交：Chromium OPFS 主路径通过、WebKit 按设计回退 localStorage 并提示、配额横幅可用；Firefox 本机 Playwright 无法启动（未勾选三浏览器全 sqlite 项），真实 Safari/Firefox 待补测，结果与限制见 docs/reports/M5.md
- **M5-05 质量护栏 2.0**：新增 e2e/（critical-path、a11y、visual 3 张基线、bench、cross-browser）；修复 Composer aria 误用与 TopBar 搜索按钮可访问名称；基准 2 万搜索 P50 11.8/P95 15.3ms、1 万滚动 ~61fps（未上虚拟列表，结论进报告）；invariants E1/E5/E6/E7/E8/E10 守卫更新；test-results/ 已 gitignore
- **M5-04 发布与更新**：新增 scripts/release.mjs 与 docs/release.md，构建 Note.app + Note_0.1.0_aarch64.dmg(5.0MB) + SHA256SUMS；Web __NOTE_VERSION__/version.json、Worker health version、设置版本与 426 重新加载、compareVersions 纯函数；ad-hoc 未公证，Apple 签名与 Tauri updater 待拍板；deploy/ 已重建；package.json 同时含 M5-05 e2e 脚本
- **M5-03 自部署体验（BYOC · 自己的服务器）**：新增 selfhost/selfhost:upgrade/selfhost:doctor（含 --dry-run 与纯函数单测）、selfhost:bundle 生成 deploy/ 独立部署包支持 Deploy to Cloudflare；设置→同步改为「云同步 Beta + 用自己的服务器同步」向导（部署按钮、复制命令、已有服务器连接、health 协议校验）；docs/deploy.md 与 README 更新到现状
- **M5-02 桌面端远程同步**：桌面端按 origin 分库接入同步（Bearer token 按 origin 存 webview 存储，偏差：未上 Keychain/未引入 tauri-plugin-http；CSP 放行 Worker 地址）；设置页服务器连接/测试与本地↔远程切换，首次连接合并 local 库独有卡片（mergeLocalIntoRemote 单测）；Worker 新增桌面渠道与 Tauri 预检测试
- **M4-07 设置改为弹窗 + 字体设置（参考 flomo 设置弹层）**：`SettingsView` 改为居中模态弹窗（遮罩模糊、左分类导航 + 右分组行、关闭按钮/Esc/遮罩关闭、焦点圈定与归还、背景 `inert` 与滚动锁定，关闭回到打开前视图）；新增 `fontPrefs.ts` + `useFontPrefs.ts` 与字体/字号/行高设置（仅作用于卡片正文与实时预览，localStorage 持久化）；通用分区改为四行下拉，移除旧主题预览卡样式（首屏 CSS 12.7KB / JS 195.2KB）。
- **M0-01 仓库骨架与共享契约**：pnpm + Turborepo monorepo（`packages/core`、`packages/db`、`packages/sync`、`apps/worker`、`apps/web`）；`@note/core` 协议 Zod schema、标签解析、文本归一化、时间、UUIDv7、三方合并、每日回顾选卡、CJK bigram 搜索索引与查询规划（300 组随机对拍）；服务端 D1 迁移 v1 与本地 SQLite 超集 schema。
- **M0-02 同步纵向切片**：Hono Worker `/api/v1/*`（初始化/登录/退出、me、push/pull、附件 R2、设备管理、逻辑备份分片、维护、协议头 426、CORS）；`@note/sync` 客户端状态机（push/pull、批量 3/50 自适应减半与恢复、显式 CAS 冲突副本、清理后迟到写 `gone` + 冲突副本、幂等 `duplicate`、invalid 屏蔽、每日维护节流）；Worker node:sqlite D1 适配器与双设备收敛集成测试。
- **M0-03 Web 本地优先界面**：暖金琥珀浅/深色 token 与对比度守卫；本地优先时间线、编辑/置顶/回收站、标签筛选、本地搜索（`#标签`、`#标签/*`、`has:image`、`is:pinned`、`after:/before:`）、每日回顾、随机漫步、热力图与月度统计、设置页（主题/服务器/Argon2id 登录/设备/导入导出）；localStorage `NoteStore` 适配器；文案唯一来源与快照守卫。
- **M0-04 Agent 基建**：根/包 `AGENTS.md`、`docs/README.md` 索引、ADR-0001–0006、体验不变量 E1–E10、M0 任务卡与模板、`pnpm verify` 聚合守卫（行数/any/skip/密钥/依赖方向/服务端派生数据/裸色值/首屏预算/UX）、质量度量日志、README/CONTRIBUTING/SECURITY/PR 与 Issue 模板。
- **M0-05 部署配置（进行中）**：`apps/worker/wrangler.toml` 模板（D1/R2/静态资源 SPA 回退）、`migrations/0001_init.sql`、wrangler 4.176.0 与 `dev`/`deploy`/`db:migrate:local` 脚本。
- **M0-06 本地库契约与 Web OPFS 接入**：新增 `@note/local-db`（`SqlExecutor` 端口、sqlite-wasm 执行器、只增不改迁移、`LocalDb implements NoteStore`、保存点事务、标签/FTS 派生索引、FTS 与暴力匹配 120 组对拍、快照导入与 localStorage 一次性迁移）；Web 新增 SQLite Worker（OPFS sahpool、动态加载 `/sqlite-wasm/index.mjs`）、主线程内存镜像 + 写后队列、Web Locks 主标签与等待接管、3 次重试与 localStorage 回退提示、配额不足横幅（导出/清理图片缓存）；根 `pnpm test:contract` 指向本地库契约测试。
- **M1-01 标签工具**：`#` 标签补全（最近/常用 + 前缀匹配 + 创建新标签，键盘可达、IME 守卫）；标签页重命名/合并面板，本地预览受影响卡片，确认后作为普通编辑分批改写并后台推送。
- **M1-02 本地搜索 FTS**：`parseSearchQuery` 下沉 `@note/core`；LocalDb 用 `notes_fts` bigram 召回 + 精确后过滤；Web 搜索经 Worker 走本地 FTS（回退仍用暴力匹配）。
- **M1-03 导出 ZIP / 导入 JSON**：无依赖 ZIP store 读写；导出 `notes/YYYY-MM.md` + `notes.json` + `manifest.json`（计数与 SHA-256）；导入支持旧 JSON、新 `notes.json` 与导出 ZIP，导出→导入计数一致。
- **M1-05 视觉系统「纸 · 墨 · 金」**：`styles.css` 扩展派生材质/阴影/字体/动效令牌与组件类（按钮、输入、纸片输入台、导航、卡片条目、面板、弹层、分段控件、统计卡）；新增零依赖线性图标 `components/Icon.tsx`；侧栏改为衬线品牌 `note.` + 三格统计 + 吸顶 `h-screen`；顶栏与正文列对齐并显示日期/状态圆点；主按钮改为墨色、琥珀金收敛为语义点缀；搜索弹层加模糊遮罩与条件胶囊；设置页改分段主题切换与面板分组；修复设置页「保存」换行、月度趋势柱不渲染、侧栏底部被顶出首屏三个观感缺陷；规范见 `docs/design/visual-system.md`。
- **M4-01 flomo HTML 导入（P1）**：设置页新增「导入 flomo（HTML / ZIP）」；本地解析 flomo 导出的 `div.memo` 时间/正文/标签，按「创建时间 + 内容哈希」去重并先预览（新增/重复/跳过原因/忽略图片数），确认后保留原始创建时间写入本地库并后台同步；新增无依赖 HTML 解析器与 deflate ZIP 读取（`readZipAsync`），解析器按需懒加载；图片暂不导入。
- **M1-06 多级标签**：侧栏标签改为可展开层级树（顶层默认展开、激活路径自动展开，父级计数按卡片去重聚合子树）；标签页新增面包屑、直接子标签胶囊与「含子标签 / 仅此标签」切换，仅作为前缀存在的父级也能浏览子孙卡片；重命名面板提示只改写标签本身、不影响子标签。
- **M1-08 主页面 flomo 式体验优化**：时间线卡片改为独立纸卡流（`memo-list` 间距 12px、圆角 16px、发丝描边 + 轻阴影）；卡片右上角常显「…」菜单收拢置顶/编辑/复制正文/复制链接/删除，底部显示「字数统计：N」与「写于/编辑于」时间（`role="menu"`、↑↓/Esc/点击外部关闭）；正文标签改为轻量胶囊（`--accent-wash` 底，仍可点击）；顶栏新增桌面端可见搜索触发器（放大镜 + 「搜索卡片」+ ⌘K 键帽）；输入台「# 标签」改为可点击按钮在光标处插入 `#`；标签页顶部复用输入台并自动补当前标签（`appendTagIfMissing`，草稿按标签隔离）。`MemoList.tsx` 拆为 `MemoList`/`MemoCard`/`MemoMenu`。
- **M1-04 桌面端本地模式**：新增 `packages/local-db/rust`（`note-local-db`：rusqlite bundled + FTS5、`PRAGMA user_version` 迁移、升级前 `.bak` 保留 3 份、保存点事务、标签/FTS/搜索与 TS 实现对齐，13 项契约测试通过）与 `apps/desktop`（Tauri 2.13，单写者 `DbActor` 线程，命令 `db_init`/`db_exec`/`db_search`/`save_backup`，按 `hash(origin)` 分库，本地模式固定 `local`）；Web 新增 `tauri.ts`/`mirror-store.ts`/`store-desktop.ts`，桌面启动跳过所有网络请求，设置页显示本地模式，导出 ZIP 落盘 `~/Downloads` 并提示路径；`pnpm test:contract` 同时跑 TS/WASM 与 Rust 契约（含 V1/V2 SQL parity）；根 `.cargo/config.toml` 将 Rust/Tauri 构建产物统一到仓库根 `target/`。
- **M1-07 标签操作**：侧栏标签树每行新增「…」菜单——置顶/取消置顶、编辑名称/图标、移动到…、删除标签（可含子标签）；置顶与图标作为标签元数据存入同步 `settings.value.tagMeta`（ADR-0007），改名/移动/删除仍为本地批量改写正文并先预览受影响卡片，删除后 Toast 可撤销；置顶标签同级排前且祖先链自动展开；`App.tsx` 拆出 `useShortcuts.ts`。
- **M2 同步与云（M2-01–M2-05）**：
  - **鉴权与安全边界**：Worker 对 `/api/v1/*` 非 GET 请求强制 Origin 白名单（同源 / Tauri / `ALLOWED_ORIGINS`），缺失或不符 403 且不写数据；客户端登录前校验 KDF 上界（argon2id、m ≤ 128MiB、t ≤ 10、p ≤ 4、16 字节盐）；设置页新增修改密码（新盐 + 新 authKey，撤销其他会话）与删除账号（当前密码二次确认，清空本地与云端）；初始化/改密密码 ≥ 12 位。
  - **同步状态机对齐**：ADR-0008 修正 conflict + 等待响应期间本地再编辑——冲突副本保存已发出本地版本并干净落地，原卡片保留更新后的本地编辑、`serverRev` 推进并保持 dirty 下轮裁决；`mergeAttachments` 改为并集优先（一方删图、另一方改正文不丢引用）；客户端新建卡片夹紧未来时间（`clientCreatedAt` 保留原值）；push 选批跳过附件未上传完成的卡片且不阻塞普通卡片；pull 支持 `minCursor` 清库全量重拉；批量自适应恢复阈值对齐 20 次成功。
  - **每周逻辑备份与恢复演练**：`apps/web/src/backup.ts` 从本地库导出 JSONL 快照（notes / 当前 revision / settings / attachments 元数据 / 按实体去重的 changes），gzip 分片每片 ≤ 4MB，manifest 记录分片 SHA-256 与卡片数/字数/附件数/lastSeq；同步到最新游标且距上次 ≥ 7 天主标签自动上传 R2，设置页显示最近备份并可立即备份；新增 `pnpm backup:restore`（`scripts/backup-restore.mjs`）支持 `--from dir|r2` 校验分片与计数并生成/执行空实例恢复 SQL，测试用真实服务端迁移建库执行恢复 SQL 核对各表计数。
  - **附件 R2 流水线**：客户端选图（最多 9 张）校验类型/大小与魔数，动态加载图片处理模块缩放长边 ≤ 2560、去 EXIF、生成 480 缩略图、SHA-256 与 UUIDv7；先上传 orig/thumb 到 R2 再推卡片，未传完卡片保持 dirty 但跳过 push；卡片缩略图网格懒加载 + 原图灯箱，下载核对 `X-Content-SHA256` 不符重试并提示，按 SHA-256 缓存（IndexedDB LRU 2GB）并支持清理；导出 ZIP 附带可得的 `attachments/` 文件与校验和。
  - **场景矩阵与测试**：补齐同 mutation 重试 3 次、同批第 2 条失败（模拟 1102 中断）重试、并发同 baseRev、双方加图/删图、旧协议 426 不写数据、pull 分页中断续传、本地库重建全量拉回、`minCursor` 重置、墓碑清理后新设备重放不复活、双设备附件上传下载等用例。
  - **headless Chromium 冒烟**：输入台选图/预览/发送、卡片缩略图（本地 IndexedDB Blob）与原图灯箱 Esc 关闭、设置页加载均通过（控制台仅未登录 `/auth/me` 401）。
  - **未获取（如实记录）**：真实 Cloudflare 免费账号部署/CPU 实测与 R2 恢复实跑；macOS Tauri 桌面端远程同步与「macOS 真机 + 浏览器」GUI 双端实测（当前桌面端仍为本地模式，双设备收敛由引擎 × 真实 Worker 集成测试模拟）；远端附件上传/下载缓存的真实浏览器联调与 Playwright 端到端用例化。

- **M3 回顾与快捷记录（M3-01–M3-03）**：
  - **每日回顾（ADR-0009）**：`selectDailyReview` 改为 64 位 FNV-1a（`hash(noteId:userId:本地日期)`，盐值 > 0 追加 `:salt`），补充 `review.test.ts` 确定性与快照用例；回顾偏好（范围标签、每日数量 3/5/7、最短卡片年龄 3/7/30 天、提醒时间）与当天盐值/已提醒标记存设备本地 localStorage（`reviewPrefs.ts` + `reviewPrefs.test.ts`）；`ReviewView` 读取偏好、底部「换一批」「范围设置」、换一批按日持久化、每张卡片可「在原时间线查看」定位 `#/note/:id`；设置页新增「回顾」区块（`ReviewPrefsPanel.tsx`）；`useReviewReminder.ts` 到点/启动补提醒，桌面端走 `show_notification`（macOS `osascript`），Web 端已授权走 `Notification`、否则轻提示带「去回顾」，当天去重；随机漫步最近 20 条 ID 跨视图持久化。
  - **桌面快捷记录（ADR-0010）**：Tauri 菜单栏托盘（左键切换小窗，菜单 打开主窗口/快捷记录/退出）、`tauri-plugin-global-shortcut` 注册 `⌘⇧Space`、`tauri-plugin-deep-link` 处理 `note://capture?text=...`（`register_all` 仅 debug）；新增 `capture` 无边框窗口（420×260、`alwaysOnTop`、失焦自动隐藏并抑制托盘点击抖动、定位到鼠标所在屏幕右上角）；主窗口关闭改为隐藏常驻、`RunEvent::Reopen` 恢复；前端 `CaptureApp.tsx` 紧凑输入（草稿 `note.draft.capture`、标签补全、`⌘Enter` 发送 600ms「已记下」后收起、Esc 收起、深链预填）；`capture_submit` → Rust 队列 + `capture-submit` 事件 → 主窗口 `useCaptureInbox` 排空并 `createNote`；`tauriListen` 薄封装 `plugin:event|listen`，不引入 `@tauri-apps/api` 运行时依赖。
  - **文档与守卫**：`docs/README.md` 索引扩到 ADR-0010；`docs/product/invariants.md` E5/E6 补小窗/快捷键/提醒守卫位置；`apps/desktop/AGENTS.md`、`apps/web/AGENTS.md` 同步模块与命令说明。

### Changed

- **M4-06 主页面参考 flomo 精修**：卡片正文里的 `#标签` 剥离到卡片顶部胶囊行（`splitCardTags`，纯标签卡片正文为空、重复标签去重），时间改为完整 `YYYY-MM-DD HH:mm`（`formatCardTime`），卡片内边距 20/24、列表间距 16、默认 `--shadow-sm`，长卡片折叠加底部渐隐；标签页顶栏左侧改为「主页 / 各级标签」面包屑（首页仍显示日期），页头去掉重复面包屑并收紧；输入台在标签页顶部显示将自动附加的 `#当前标签`，发送键改为 36px 方形墨色箭头按钮；新增 `IconHome`/`IconSend`，截图脚本增加 `tag` 场景；首屏 CSS 13.0KB（≤15KB）、JS 194.0KB（≤200KB）。
- **M4-05 侧栏标签树细节精修**：对照参考交互重做标签树行——悬停/激活整行 10px 圆角高亮（含展开箭头与「…」），右侧计数与「…」同槽互换（悬停 / 键盘聚焦 / 菜单展开时计数淡出、更多按钮接管原位，触屏 `hover: none` 回落为并排常显），展开子级加 1px 淡色引导线并止于末节点行中线，展开指示改为实心小三角（展开朝下、折叠朝右），行高 36px、标签名 ink / 计数 muted / `#` 金色，激活行带 `aria-current="page"`；首屏 CSS 12.8KB（≤15KB）、JS 193.5KB（≤200KB）。
- **M4-04 macOS 桌面端原生体验精修**：主窗口启用 Overlay 标题栏（内容延伸到交通灯下方，侧栏 46px 顶部留白，侧栏顶部悬浮拖动条 + TopBar/日期为 `data-tauri-drag-region` 拖动区，capabilities 加 `core:window:allow-start-dragging`）；中文原生菜单栏（Note：关于 Note/服务/隐藏/隐藏其他/全部显示/退出 Note；编辑：撤销/重做/剪切/复制/粘贴/全选；显示：打开主窗口/快捷记录/全屏；窗口：最小化/缩放/关闭窗口，菜单事件接线主窗口与小窗）；托盘改用单色模板图标 `icons/tray-template.png`（`icon_templated`，随浅/深色菜单栏反色），菜单「打开主窗口 / 快捷记录 / 退出 Note」；主窗口几何记忆（`window_state.rs`，`window-state.json` 防抖落盘，启动按可见显示器工作区夹紧恢复，最大化/全屏不覆盖，越界/断屏夹紧，含 6 个 Rust 单测）；`show_main` 先收起小窗并 `app.show()` 取消 ⌘H 隐藏；快捷记录小窗改为透明圆角纸面（16px 圆角 + 原生阴影）、顶部可拖动、随内容在 260–460 间自适应高度且左上角锚点不漂移（`resize_capture` + `captureSize.ts` 镜像测量，4 个单测）、快捷键提示「⌘↵ 记下并收起 · Esc 收起」常显；`note://note/<id>` 深链打开主窗口并定位卡片（桌面端「复制链接」改为 `note://note/<id>`，`useDesktopLinks` + `take_pending_note`）；桌面端导出 ZIP 后 Toast 增加「在访达中显示」（`reveal_in_finder` 仅接受存在的绝对路径）；桌面端运行环境标记 `html[data-platform='macos']` 与生产态非输入区右键菜单、图片拖拽守卫；顺手修复 `useCaptureInbox`/`useDesktopLinks` 在 StrictMode 双调用下丢队列/丢深链的问题。

- 侧栏顶部参考 flomo 重做：品牌右侧去掉重复的 ⌘K，改为「立即同步」（刷新图标，同步中转圈，未登录/离线/桌面本地模式禁用）与「设置」（当前页高亮）两个图标按钮，底部只留回收站；三格统计改为 26px 衬线大数字 + 小标签、去掉竖分隔线与区块发丝线；热力图从 10 周 6px 小点改为 12 个自然周（周一起）的自适应圆角方格，档位 0–4 用 `--line` 淡底与 `--accent` 混色区分，今天加 1.5px 金边，列下按「列内含某月 1 日」标月份（如 10月/11月/12月）；热力计算拆至 `apps/web/src/heat.ts`（新增 `heatWeeks`，`view.ts` 回到 400 行内），并补充 `sideHeatSummary`/`heatCellTitle` 文案与 `role="img"` 摘要。
- 服务端设置同步处理拆至 `apps/worker/src/setting.ts`；同步回执应用拆至 `packages/sync/src/apply.ts`；同步引擎测试按 push/pull 拆分以满足单文件 ≤ 400 行。
- 同步批量自适应拆至 `packages/sync/src/limits.ts`；Web `App.tsx` 同步生命周期拆至 `useSync.ts`（含每周备份与附件上传编排），首屏预算保持 184.7KB JS / 9.0KB CSS。
- Web `App.tsx` 拆出 `router.ts`、`useTheme.ts`、`useNoteActions.ts`、`settingsActions.ts`、`components/TopBar.tsx`。
- pnpm 12 构建脚本放行改用 `pnpm-workspace.yaml` 的 `allowBuilds`（esbuild、workerd）。
- Web 本地库切换为 `bootstrap.ts` + `sqlite-worker.ts` + `store-sqlite.ts`；搜索改为异步 `search(query)`；设置页导出改为 ZIP，导入支持 JSON/ZIP；`TagView.tsx`、`NoticeBanners.tsx`、`Toast.tsx` 从 `App.tsx` 拆出。

- 设置页参考 flomo 全面改造（M4-02）：由单列长滚动改为纸页式双栏——左栏 216px 分类导航（通用 / 快捷键 / 同步与设备 / 每日回顾 / 数据 / 账号与安全，按桌面模式与登录态由 `settingsNav.ts` 收敛并自动回退）+ 底部存储状态卡，右栏眉题分组 + 白卡行（标题 14px + 说明 12px + 右侧控件，行间发丝线，内容最大 680px）；<1024px 左栏变顶部横向吸顶分类胶囊；设置路由主列放宽到 1080px 且顶栏同步对齐。主题改为三张迷你纸页预览卡（跟随系统为明暗各半，选中金边光环 + 勾选）；每日回顾提醒改为 `role="switch"` 开关（开启补默认 21:00、关闭清空时间，`setReviewReminder` 纯函数）并按通知权限展示允许按钮 / 禁用说明；新增「快捷键」只读速查（键帽 `.kbd`，桌面端显示快捷记录 ⌘⇧Space）；同步页重排为账号行（字母头像 + 同步状态 + 立即同步/退出）、设备行（撤销 / 已撤销胶囊）与云端备份行，未登录时服务器地址与登录表单改为分组行；数据页按备份迁移 / 本地存储分组，危险操作行用 `--danger`；账号安全页改为密码行 + 危险操作行。新增设置专属文案 `settingsCopy.ts` 并入 `COPY`、`--raised` / `--switch-knob` 派生令牌与 7 个线性图标；`settingsNav.test.ts`（5 项）与 `reviewPrefs.test.ts` 提醒开关用例；首屏 CSS 10.9KB（预算 15KB）、JS 192.5KB（预算 200KB）。
- 视觉与交互精修（M4-03，「纸 · 墨 · 金」v2）：`styles.css` 增派生材质令牌 `--grain`（SVG 纸纹）/`--glow-2`/`--shadow-hover`/`--surface-2`/`--radius-sm`，`body` 叠纸纹 + 双层暖光，`h1–h3` 平衡换行；新增 `.page-head` 统一标签/统计/回顾/随机/回收站页头，标签页操作降噪为文字按钮 + 线性图标，随机页下拉改自绘箭头卡片与起步卡；`.day-head` 今日加金点、日期线与区块头改渐隐发丝线；卡片流 gap 14、`card-in` 错峰入场、悬停上浮 + 阴影加深、置顶 42% 金色晕染、`…` 悬停/聚焦显现触屏常显、`.is-menu-open` 提升层级防遮挡；输入台聚焦柔光环、空态「记下」退为安静文字、工具按钮改幽灵态 + 线性图片图标；`.view-in` 220ms 路由淡入；统计页重做年度热力（按周分列、仅 1 日标月、窄屏默认停在最近一周、今天金环）与月度柱（空月 3px 淡条、窄屏标签不换行）；`view.ts` 新增可单测的 `sideCharStat`（侧栏字数不再出现 `0.0 万字`），`copy.ts` 增统计单位/回收站副标题/随机/搜索提示文案；`.popover` 窄屏限宽避免遮挡「记下」。首屏 CSS 12.2KB（≤15KB）、JS 192.9KB（≤200KB）。

### Pending（不虚构为已完成）

- M0-05 真实 Cloudflare 免费账号部署与 `push(3)` / `pull(50)` / 登录 / 附件 PUT 的 CPU 与查询数实测，以及据此锁定批量上限。
- M0-06 Safari 17 / Firefox 的 OPFS 持久化实测、真实配额写满后的 `SQLITE_FULL`/`QuotaExceededError` 复现（本机仅验证 Chromium headless）；多标签 BroadcastChannel RPC（当前为非目标，先做 Web Locks 单主标签 + 接管）。
- M1-04 桌面端 release/dmg 打包、代码签名与公证（当前仅验证 debug `.app` 构建与真实 GUI 冒烟）。
- Playwright 端到端、视觉快照、axe 无障碍扫描、2 万张卡片搜索基准。
- M2 真实 Cloudflare 账号部署（Worker/D1/R2）、`pnpm backup:restore --from r2` 实跑、macOS Tauri 远程同步与真机 GUI 双端收敛实测、远端附件上传/下载缓存的真实浏览器联调与 Playwright 端到端用例化。
- M3 真机 GUI 可视化走查（托盘点击、`⌘⇧Space` 全局快捷键、失焦隐藏、`note://capture` 预填）：本会话 `screencapture` 全黑且 System Events 权限违例（-10004），仅完成 `cargo check`、debug app 构建、`open note://capture?text=...` 唤起与 headless Chromium mock IPC 冒烟；release/dmg 打包未做。
