# Changelog

本文件遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)；版本号遵循 SemVer（`0.x` 阶段次版本表里程碑，`protocol` 整数独立递增）。

## [Unreleased]

### Added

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

### Changed

- 侧栏顶部参考 flomo 重做：三格统计改为 26px 衬线大数字 + 小标签、去掉竖分隔线与区块发丝线；热力图从 10 周 6px 小点改为 12 个自然周（周一起）的自适应圆角方格，档位 0–4 用 `--line` 淡底与 `--accent` 混色区分，今天加 1.5px 金边，列下按「列内含某月 1 日」标月份（如 10月/11月/12月）；热力计算拆至 `apps/web/src/heat.ts`（新增 `heatWeeks`，`view.ts` 回到 400 行内），并补充 `sideHeatSummary`/`heatCellTitle` 文案与 `role="img"` 摘要。
- 服务端设置同步处理拆至 `apps/worker/src/setting.ts`；同步回执应用拆至 `packages/sync/src/apply.ts`；同步引擎测试按 push/pull 拆分以满足单文件 ≤ 400 行。
- Web `App.tsx` 拆出 `router.ts`、`useTheme.ts`、`useNoteActions.ts`、`settingsActions.ts`、`components/TopBar.tsx`。
- pnpm 12 构建脚本放行改用 `pnpm-workspace.yaml` 的 `allowBuilds`（esbuild、workerd）。
- Web 本地库切换为 `bootstrap.ts` + `sqlite-worker.ts` + `store-sqlite.ts`；搜索改为异步 `search(query)`；设置页导出改为 ZIP，导入支持 JSON/ZIP；`TagView.tsx`、`NoticeBanners.tsx`、`Toast.tsx` 从 `App.tsx` 拆出。

### Pending（不虚构为已完成）

- M0-05 真实 Cloudflare 免费账号部署与 `push(3)` / `pull(50)` / 登录 / 附件 PUT 的 CPU 与查询数实测，以及据此锁定批量上限。
- M0-06 Safari 17 / Firefox 的 OPFS 持久化实测、真实配额写满后的 `SQLITE_FULL`/`QuotaExceededError` 复现（本机仅验证 Chromium headless）；多标签 BroadcastChannel RPC（当前为非目标，先做 Web Locks 单主标签 + 接管）。
- M1-04 桌面端 release/dmg 打包、代码签名与公证（当前仅验证 debug `.app` 构建与真实 GUI 冒烟）。
- Playwright 端到端、视觉快照、axe 无障碍扫描、2 万张卡片搜索基准。
