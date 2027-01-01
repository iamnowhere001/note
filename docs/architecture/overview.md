# note 工程架构总览（当前实现）

> 何时读我：第一次接触仓库、调整目录与依赖边界、新增一个功能或评审结构改动时。（最近复核：2027-01）
> 本文件描述**仓库现状**（2027-01-01 更新）。规则以 `docs/spec/Note-产品与技术方案-v3.0.md` 为准，协作与迭代架构（为什么）见 [`agent-iteration.md`](agent-iteration.md)，开工流程见根 `AGENTS.md` 与 [`task-execution-flow.md`](task-execution-flow.md)。

## 1. 一图看懂

```text
┌──────────────────────────── apps/web（React 19 + Vite 8 + Tailwind 4）────────────────────────────┐
│  App.tsx / views / components / capture            纯逻辑 domain/*（可单测）   design/*（tokens · copy）│
│        │                                                                                        │
│  hooks/use*（副作用编排）──► store/*（NoteStore 实现，同步接口 + 写后队列）──► packages/sync（状态机）│
│                                   │                                   │                        │
│                     sqlite-wasm + OPFS（Worker）         localStorage（回退）     api/*（HTTP 通道）│
└───────────────────────────────────┼───────────────────────────────────┼────────────────────────┘
                                    │ Tauri IPC（db_init / db_exec / db_search）
                         apps/desktop（Tauri 2 · Rust LocalDb）
                         apps/mobile（Tauri 2 Android · Rust LocalDb，复用 apps/web/dist，ADR-0067）
                                    │
                                 （可选）HTTPS /api/v1/*
                                    ▼
                apps/worker（Hono 5 on Cloudflare Workers）──► D1（notes / revisions / changes / settings …）
                                                             └─► R2（附件原图/缩略图、每周逻辑备份）
```

共享包依赖方向固定为 **`packages/core ← packages/db ← packages/sync ← apps/*`**（另有 `packages/local-db` 实现 `NoteStore` 端口，被 `apps/web` 与桌面 / 移动契约测试使用）：

| 包 | 职责 | 允许依赖 |
|---|---|---|
| `packages/core` | 协议 Zod schema、标签解析、搜索规划（CJK bigram）、时间、合并、回顾选卡、联想向量 | 零运行时依赖（仅 zod） |
| `packages/db` | 两套 SQL schema 唯一来源：服务端 D1 迁移、本地 SQLite 超集 schema | — |
| `packages/sync` | `NoteStore` 端口、`SyncEngine`（push/pull/退避/冲突应用） | `@note/core` |
| `packages/local-db` | sqlite-wasm `LocalDb implements NoteStore` + Rust 版 `note-local-db`（共享同一份迁移 SQL） | core / db / sync |
| `apps/worker` | Hono Worker：`/api/v1/*`、鉴权、push/pull 裁决、附件转存、备份分片、维护 | core / db（dev: sync） |
| `apps/web` | React 客户端（分层见 §2） | core / local-db / sync |
| `apps/desktop` | Tauri 2 壳 + Rust LocalDb + 托盘/快捷键/小窗，复用 `apps/web/dist` | — |
| `apps/mobile` | Tauri 2 Android 移动壳（`com.note.mobile`）：复用 `apps/web/dist` 与 `packages/local-db/rust`，`db_*` 契约同桌面端，另含备份 MediaStore、分享 intent、快捷方式 / 通知路由、系统栏与触感；自签名 APK 经 GitHub Release 分发（ADR-0067） | — |
| `apps/site` | note. 官网（Astro 静态站，独立部署 Cloudflare Pages；构建只读 `src/data/releases.json`，不请求 GitHub） | —（独立包，不引共享包） |

**不变量**：搜索、标签解析、备份打包、清理编排只在客户端；Worker 不存任何派生数据（无 FTS、无标签表、无 `user_id`）。

## 2. apps/web 分层（`apps/web/src`）

根目录只放 5 个文件：`main.tsx`（入口）、`App.tsx`（应用壳与路由装配）、`types.ts`（跨层共享类型）、`styles.css`（样式入口）、`vite-env.d.ts`。其余按层入目录：

| 目录 | 层 | 职责 | 依赖允许 |
|---|---|---|---|
| `app/` | 装配层 | 启动引导、路由、`lazyViews` 按需视图、平台适配（桌面桥/深链/PWA/设置回调与托盘桥编排；`runtime.ts` 运行时能力层区分 web / desktop / android，Android 手机壳另有底部输入坞与返回键栈，ADR-0067） | 任意内层 |
| `api/` | 通道层 | Worker HTTP 通道、登录参数校验、桌面端 Token、可选大模型客户端 `llm.ts`（OpenAI 兼容；`requestAnnotation` / `requestWeeklyAnnotation` / `requestMapInsight`，ADR-0032/ADR-0033/ADR-0034） | core / sync / domain / design |
| `store/` | 持久层 | `NoteStore` 的 Web/桌面适配、SQLite Worker 协议、内存镜像、本地搜索入口、附件上传下载队列、每周备份执行器 | core / local-db / sync / api / domain / design / app/tauri（平台桥） |
| `domain/` | 纯逻辑层 | 无 React/网络/持久层依赖的领域逻辑与类型；浏览器标准 API（Blob/Storage/编解码）集中在 `transfer/` 与 `prefs/`；按子域分目录（见下表） | 同层 / design / core / sync |
| `design/` | 单源层 | 设计令牌 `tokens.ts`、界面文案 `copy.ts`（统一出口；合并/再导出 `settingsCopy` / `copyTemplates` / `statsCopy` 等，另按区域配 `settingsSyncCopy` / `accountSecurityCopy` / `syncCopy` / `bootCopy` 等；`copyBoundary.test.ts` 守卫界面层不硬编码中文；仅懒加载视图使用的文案放 `viewLazyCopy` / `learnFigureCopy` / `settingsSyncViewCopy`，不并入首屏 `COPY`） | core（仅品牌/比较纯函数） |
| `hooks/` | 副作用层 | `use*` React hooks：写操作、同步生命周期、快捷键、主题、快捷记录等 | store / api / domain / design / app |
| `components/` `views/` `capture/` | 界面层 | 通用组件（根目录**禁止平铺文件**，按域归位见下方「组件目录地图」）、路由视图、快捷记录小窗界面 | 向内任意 |
| `styles/` | 样式层 | CSS 模块，由 `styles.css` 按顺序 `@import`；`settings.css` 由 `SettingsView` 打开时按需注入（见 `docs/design/visual-system.md`「样式文件地图」） | 无 |

**`components/` 组件目录地图**（根目录只允许子目录，`COMPONENT_FLAT` 守卫防回潮；新增组件放对应域或同域已存在目录）：

| 子目录 | 职责 | 代表组件 |
|---|---|---|
| `settings/` | 设置页各分区、同步面板与设置原语 | `SettingsView` 用到的 `Settings*`、`SettingsPrimitives`（`SettingsGroup`/`SettingsRow`/`SettingsInlineConfirm`/`Switch`/`Segmented`）、`AccountSecurityPanel`、`Sync*`、`CloudflareDeploy`、`BackupImportStage`、`FlomoImportPanel` |
| `notes/` | 首页/标签页的笔记流、输入台与卡片交互 | `MemoList` `MemoCard` `MemoMenu` `MemoEditFields` `AttachmentGrid` `EditAttachments` `Composer` `ComposerDock` `HomePageMenu` `TrashMenu` `RelatedDialogHost` `AnnotationMenuItem` `SmartPrefs` |
| `shell/` | 应用外框、导航、搜索与全局提示 | `Sidebar` `SideNav` `TopBar` `CategoryNav` `BackTop` `NoticeBanners` `SearchOverlay` `SearchSaveForm` `SearchHighlighted` `TopicMenu` `TopicRenameDialog` `UpdateIndicator` |
| `tags/` | 标签树、标签页与标签编辑/排序弹窗 | `TagTree` `TagAllBar` `TagPinned` `TagCrumbMenu` `TagMenu` `TagPageMenu` `TagDialog` `BatchTagDialog` `TagSortDialog` |
| `review/` | 每日/每周回顾与批注展示 | `ReviewStage` `AnnotationEntry` `AnnotationNote` `WeeklyAnnotation` `WeeklyPickerPanel` |
| `icons/` | 图标集合与图标包装 | `Icon` `IconDocs` `IconGlobe` |
| `ui/` | 无业务语义的通用界面原语 | `DialogShell` `Toast` `Menu` `SelectField` `SvgIcon` `IconPicker` `ImageRemoveButton` `CompletionList` `PresetIcon` `PageSortMenu` |
| `stats/` | 记录统计页专用组件 | `StatsHeatmap` |
| `docs/` `rich/` `learn/` `tools/` `map/` `walk/` `shortcuts/` | 知识库文档（含 `editor/`）、富文本编辑器、学习·九讲、思维工具（首页/阅读页/地基与板块脉络/桥接，ADR-0056）、认知地图、漫步、快捷键速查 | 各域自成一目录，页面壳在 `views/` |

**`domain/` 子域**（每个模块与同目录 `*.test.ts` 成对）：

| 子域 | 模块 | 说明 |
|---|---|---|
| `notes/` | `view.ts` `heat.ts` `stats.ts` `statsInsights.ts` `related.ts` `conflicts.ts` `capsules.ts` `onThisDay.ts` `historyOpen.ts` `relatedOpen.ts` `trash.ts` `dedupe.ts` `categoryFilter.ts` `homeViewPrefs.ts` | 时间线分组/统计/标签树、热力、统计维度与洞察、卡片联想与弹窗总线、冲突配对与差异、时间胶囊、那年今日、版本历史弹窗总线、回收站到期、笔记去重计划、分类筛选、首页排序偏好 |
| `search/` | `pinyin.ts` `searchCompletion.ts` `searchPrefs.ts` `savedSearches.ts` | 拼音/首字母派生索引、搜索框补全、最近搜索与排序偏好、主题（保存的搜索） |
| `tags/` | `tagActions.ts` `tagCompletion.ts` `tagExport.ts` `tagFilter.ts` `tagMeta.ts` `tagRename.ts` `tagSort.ts` `tagSuggestOpen.ts` `tagTreeState.ts` `tagView.ts` | 标签移动/删除计划、`#` 补全、按标签导出 Markdown、侧栏标签搜索过滤、标签元数据（置顶/图标/同级顺序）、重命名/合并计划、排序纯逻辑、标签建议入口总线（M104-09）、标签树展开状态与本地记忆、标签页排序与来源筛选视图状态 |
| `review/` | `reviewPrefs.ts` `reviewRhythm.ts` `reviewSession.ts` `reviewStatus.ts` `weekly.ts` | 回顾偏好与本地盐值、回顾节律、回顾会话、托盘回顾态、每周回顾（含跨周回看/选周纯函数） |
| `ai/` | `llmConfig.ts` `llm.ts` `annotation.ts` `weeklyAnnotation.ts` `relatedPick.ts` `tagSuggest.ts` `weeklyPage.ts` `weeklyPageSpec.ts` `taskRegistry.ts` `runMeta.ts` `playground.ts` `debugSession.ts` `llmCache.ts` `taskFlags.ts` `usageLedger.ts` `cacheAdmin.ts` | 可选大模型 API 配置校验、请求/响应纯函数与错误分类、容错 JSON 提取、批注内核（提示词 v3：基础提问 + 四个视角取向段；对读变体/沉默哨兵/输出契约/最小片段/缓存 v3 按视角与来路分槽、对读独立命名空间）、周记批注 L2 v2 内核（3 关键词 + 拉扯 + 一问 JSON 契约/选片段/周快照缓存 `note.annot.week.v2.*`）、LLM 任务注册表（四任务统一的输入/输出、层级、超时、思考策略、提示词、契约与缓存描述）与运行元信息（耗时 / usage / 缓存命中）、校样台素材与输入组装、内存调试记录、本机缓存清理、任务开关、本机用量账本（每次真实请求含调试、无 usage 不估算）、相关挑选（top 8 候选 → ≤3 条 + 理由、缓存 `note.related.ai.v1.*`、可切回本机排序）、标签建议（仅从已有标签挑 1–3 个、不缓存、点 chip 才走既有加标签通道）与本周一页（关键词 ≤3 + 三条要点 + 一个问题，周快照缓存 `note.weekly.page.v1.*`，确认后经既有 `createNote` 存卡）内核、缓存分类统计与按类清除（ADR-0032、ADR-0033、ADR-0034、M104-02、M104-03、M104-04、M104-05、M104-09、M104-10） |
| `walk/` | `walk.ts` `walkSession.ts` `guide.ts` | 循迹候选与相关度、共享线索、足迹会话持久化、本机沿途一问确定性提示（大模型批注已迁 `domain/ai/annotation.ts`）（ADR-0027、ADR-0033） |
| `map/` | `mapTypes.ts` `mapTerms.ts` `mapNames.ts` `mapLayout.ts` `mapView.ts` `mapExport.ts` `cognitiveMap.ts` `contours.ts` `mapInsight.ts` | 认知地图建图（标签高地/内容高地/零星随记、命名清洗去重与 12 硬上限）、确定性布局与牵引边、等高线高度场、本机地形解读与可选大模型命名/解读缓存读写（M104-10 起含可选「可以接着写」`next` 两条，旧缓存兼容）、画布视口数学、独立 SVG 地形导出（ADR-0028、ADR-0032、M59-01） |
| `learn/` | `types.ts` `lessons.ts` `lessons-what.ts` `lessons-choose.ts` `lessons-how.ts` `check.ts` `progress.ts` `bridge.ts` | 学习 · 九讲内容（三卷）、学习体检题库与评分、本地已读/已练进度、讲义关键词与用户卡片桥接匹配 |
| `transfer/` | `export.ts` `backupImport.ts` `download.ts` `zip.ts` `flomo.ts` `flomo-html.ts` `flomo-parse.ts` `backup.ts` `snapshot.ts` `attachment-blobs.ts` `attachment-format.ts` `attachment-registry.ts` `image-process.ts` `exportStamp.ts` `hash.ts` `storage-facts.ts` | 导出/导入（预览校验、覆盖/合并、图片恢复）、无依赖 ZIP、flomo 解析、每周逻辑备份、快照格式、附件流水线与图片缓存、导出时间戳、SHA-256 与存储统计 |
| `prefs/` | `accountSecurity.ts` `deviceOrder.ts` `fontPrefs.ts` `llmPrefs.ts` `networkPrefs.ts` `settingsNav.ts` `shortcutPrefs.ts` `smartPrefs.ts` | 账号安全纯校验、设备排序、字体偏好、大模型配置（只存本机、默认关闭）、网络与隐私偏好、设置分类收敛、全局快捷键偏好、本地智能开关 |
| `about/` | `changelog.ts` `changelogDigest.ts` `releaseNotes.ts` `update.ts` | 解析 CHANGELOG、更新日志摘要、更新说明分组、桌面端更新纯状态机与移动端版本比较 |
| `rich/` | `richText.ts` `mention.ts` `editorTagSpans.ts` | 轻标记富文本解析/渲染/纯文本换算、`@memo` 提及标签与候选过滤、编辑器内 `#标签` 区间（见 ADR-0018） |
| `docs/`（含 `ai/`，M104-06 起） | `paste.ts` `keys.ts` `tree.ts` `historyDiff.ts`；`docs/ai/selectionAsk.ts` `docChunks.ts` `digest.ts` `docQa.ts` `diff.ts` `polish.ts` | 知识库文档纯逻辑：白名单粘贴转换、链接分类与锚点、键位/IME 意图、树不变量/排序偏好/历史 diff；文档 AI 选区问 AI（解释 / 反问 / 找相关卡片）、文档要点（3–5 条要点，缓存 `note.doc.ai.v1.*.digest`）、文档问答（本机切块 top 3 检索、引用校验与依据不足，不缓存）、选区润色 / 改写（LCS 行级与字符级 diff、四动作提示词、确认后才替换、不缓存）与要点插入 Markdown 块；渲染器与编辑器放 `components/docs/`（ADR-0049–0052、ADR-0058） |
| `tools/` | `types.ts` `tools.ts` `search.ts` `load.ts` `prefs.ts` `foundation.ts` `sectionAtlas.ts` `atlas/*.ts` | 思维工具目录/编号/相邻篇/目录检索/已读与折叠偏好、按需加载 JSON 与九讲进度复用；基本世界观地基数据与 `#/learn/diji` 路由；02–09 板块脉络数据（`atlas/<板块>.ts`）与 `#/learn/deep/<板块>` 路由（ADR-0056） |

**主要读写路径**（改功能前先对号入座）：

- **写卡片**：`hooks/useNoteActions` → `store/*` 落本地库（同步接口立即返回）→ `packages/sync` 的 `SyncEngine` 450ms 防抖后台 push；桌面端由 `store/store-desktop` 经 Tauri IPC 写 Rust LocalDb。
- **搜索**：`store/localSearch`（统一入口）→ Web：SQLite Worker `notes_fts` bigram 召回 + 精确后过滤（`packages/local-db/src/search.ts`）；桌面：`db_search`（Rust）；回退：`domain/notes/view.ts` 的暴力匹配。
- **附件**：`hooks/useComposerImages` 选图 → `domain/transfer/image-process`（动态加载）缩放/缩略图/SHA-256 → `domain/transfer/attachments` 先传 R2 再推卡片 → 本地 Blob 缓存（IndexedDB）。
- **导出/备份**：`domain/transfer/export`（ZIP）与 `domain/transfer/backup` + `store/backupRunner`（每周 R2 逻辑备份）。
- **桌面壳**：`app/bootstrap` 检测 Tauri → `store/store-desktop`；`app/tauri` 与 `app/desktop` 只做薄桥接，不引入 `@tauri-apps/api` 运行时依赖。
- **手机壳**：`app/bootstrap` 检测 Tauri → 复用 `store/store-desktop`；`apps/mobile` 提供 `db_*` 与系统能力命令（分享 intent、快捷方式、每日回顾通知、安全区 insets、返回键栈）；Android 专属样式收在 `html[data-platform='android']`，桌面与 PWA 不受影响（ADR-0067）。

## 3. 其余目录地图

| 路径 | 内容 |
|---|---|
| `apps/worker/src/` | `app.ts`（Hono 路由装配）、`auth.ts` / `password.ts`（鉴权与口令哈希；Passkey 已下线，ADR-0038）、`push.ts` / `push-plan*.ts`（`push-plan.ts` 组合根 + `push-plan-ops.ts` / `push-plan-docs.ts` 对等 planner + `push-plan-base.ts` 共享基座）/ `pull.ts` / `adjudicate.ts` / `notes.ts` / `setting.ts`（同步裁决）、`files.ts`（R2 附件）、`backups.ts`、`maintenance.ts`、`usage.ts`、`setup.ts`、`pair.ts`、`types.ts`/`util.ts`（连接令牌与 capture 已下架，ADR-0048）；`test/` 用 `node:sqlite` 模拟 D1 |
| `apps/worker/migrations/` | D1 迁移 `0001`–`0009`（只增不改）；`packages/db/src/server.ts` 同步维护 |
| `packages/local-db/src/` | TS 实现：`local-db.ts`（保存点事务）、`notes-repo.ts` / `tags-index.ts` / `state-repo.ts` / `search.ts` / `history-repo.ts`、`migrations.ts`、`wasm*.ts`、`migrate.ts` |
| `packages/local-db/rust/` | Rust 实现 `note-local-db`（rusqlite bundled + FTS5），与 TS 共用迁移 SQL（`migrations-parity.test.ts` 锁定） |
| `apps/desktop/src-tauri/src/` | `lib.rs`（`DbActor` 与命令）、`quick.rs`（托盘/快捷键/深链/听写）、`menu.rs`、`window_state.rs` |
| `apps/mobile/src-tauri/src/` | `lib.rs`（命令注册 + 移动入口）、`db.rs`（`DbActor` 单写者 + `db_*` 命令）、`mobile.rs`（备份保存、分享 intent、快捷方式路由、通知、系统栏、触感）；Android 侧 `MainActivity.kt`（返回键栈 / `NoteStoragePlugin`）、`ReviewReminderReceiver.kt`、`res/xml/shortcuts.xml` |
| `apps/web/public/` | `sw.js`（离线壳）、`manifest.webmanifest`、`_headers`、`pinyin.json`、`icons/` |
| `deploy/` | **生成物**：`pnpm selfhost:bundle` 产出的 Deploy to Cloudflare 独立部署包，不要手改 |
| `e2e/` | Playwright：`critical-path` / `a11y` / `visual` / `bench` / `cross-browser` / `rich-editor` 等 77 个 spec；**不在 `verify` 快链**，由 `pnpm verify:full` 与 CI 的 e2e job 跑 |
| `scripts/` | 运维与流程脚本（`selfhost*`、`release*`（`release-net` / `release-remote` / `release-flow`）、`windows-release*`、`android-release*`、`backup-restore`、`close-card` + `close-card-lib`、`metrics` + `metrics-lib`、`git-hooks*`、`verify-full` / `verify-parallel`、`screenshot`、`measure-limits`）+ `verify/`（`guards.mjs`、`budget.mjs`、`docs-facts.mjs` 及各自 `-lib`/测试） |

## 4. 扩展指南（改哪里）

| 要做的事 | 落点 | 必做检查 |
|---|---|---|
| 新增需调用大模型的功能 | 设置入口与配置复用 `domain/prefs/llmPrefs.ts`（`readActiveLlmConfig()` 闸门）；先在 `domain/ai/taskRegistry.ts` 登记任务（提示词 / 输出契约 / 缓存读写 / 超时与思考策略 / 层级），经 `api/llm.ts` 的 `runLlmTask` 统一运行（默认缓存优先，`refresh` 强制重取、`debug` 不读写缓存，返回含耗时 / usage / 缓存命中的 `meta`）；批注类复用 `domain/ai/annotation.ts`（截断/沉默/契约/缓存 v2）；结果缓存放对应 `domain/<子域>/`；新缓存键前缀登记到 `domain/ai/llmCache.ts` | 默认关闭、显式触发、最少片段、只写本机缓存可清除；关闭总开关不读缓存；补提示模板/解析单测与 ADR |
| 新增纯逻辑 | `apps/web/src/domain/<子域>/xxx.ts` + 同目录 `xxx.test.ts`（中文行为句） | 不 import DOM/React/store；`pnpm check` |
| 新增界面视图 | `views/XxxView.tsx` + `components/` + `design/copy.ts` 文案 + 对应 `styles/<区域>.css` | 对比度（`tokens.test.ts`）、文案（`copy.test.ts`）、键盘可达、`pnpm screenshot` |
| 新增副作用编排 | `hooks/useXxx.ts` | 写操作先写本地库；UI 不等网络 |
| 新增/修改 Worker 接口 | `apps/worker/src/app.ts` 装配 + 领域模块；先改测试 | 先写 ADR（协议/语义变更）、`pnpm test:worker` + `pnpm test:sync` |
| 新增 D1 迁移 | `apps/worker/migrations/NNNN_*.sql` + `packages/db/src/server.ts` | 迁移只增不改；测试用迁移文件建库；`pnpm selfhost:bundle` 刷新 `deploy/` |
| 改本地表结构 | `packages/db/src/local.ts` + `packages/local-db/src/migrations.ts` + `rust/src/migrations.rs` | parity 测试 + `pnpm test:contract`（TS/WASM 与 Rust） |
| 新增文案 | `apps/web/src/design/copy.ts`（设置/账号/同步/启动/统计等按职责拆 `design/*Copy.ts`，统一并入/再导出 `COPY`） | `copy.test.ts` 键快照、`copyBoundary.test.ts` 界面层不硬编码中文 |
| 新增设计令牌 | `apps/web/src/styles/tokens.css` + `design/tokens.ts` 同步 | `tokens.test.ts` 对比度；不得改 11 个不变量色值 |
| 新增文档 | 放到 `docs/` 对应子目录并在 `docs/README.md` 登记一行 | `pnpm verify:guards`（断链/索引行号） |
| 新决策 | `docs/adr/0067-*.md`（下一号 `0068`） + `docs/README.md` 登记 | 协议/schema/状态机语义或产品边界变更必须先有 ADR，并同步回写 v3.0；新 ADR 必须独立 `docs(adr):` 提交并先于引用它的实现（commit-msg 守卫校验） |

## 5. 质量门（一条命令：`pnpm verify`）

完整命令表见 `docs/commands.md`。`verify` 依次执行：

1. `verify:guards` — 源码红线：单文件 ≤ 600 行（TS/JS 测试与 Rust `tests/` 目录豁免，扫描含 `.rs`）、**`apps/web` 新文件 ≤ 400 行且存量 400+ 文件只许减不许增（棘轮，基线 `scripts/verify/line-budget-allow.json`）**、无 `any` / `@ts-ignore` / `skip`（Rust 含 `#[ignore]`）、无密钥、依赖方向与 **Web 分层（`WEB_LAYER`）**、**组件根目录无平铺（`COMPONENT_FLAT`）**、**无调试残留（`NO_CONSOLE` / `NO_DEBUGGER`，Rust 含 `dbg!` / `println!`）**、服务端无派生表、组件/视图无裸色值、**源码无控制字符（防二进制污染）**、**文档相对链接有效且无孤儿文档（`ORPHAN_DOC`）**、**`spec-index.md` 行号与规格标题一致**。
2. 并行：`test:selfhost` / `test:release` / `test:verify` / `test:close-card` / `test:hooks` / `test:metrics` / `test:docs-facts`（各脚本纯函数单测）、`test:coverage`（v8 覆盖率阈值：core 与 web domain）、`check`（Turbo：9 个包 `typecheck` + 单测 + oxlint，含 `tokens` / `copy` / `copyBoundary` 体验守卫）、`test:sync`（Worker × 同步引擎集成收敛）、`test:contract`（LocalDb TS/WASM 与 Rust 契约，无 cargo 时 Rust 部分明确跳过）、`build`（Web / Worker 构建）。
3. `verify:budget` — 按 `dist/manifest.json` 的入口静态闭包统计首屏 JS gzip ≤ 240KB、CSS ≤ 30KB（懒加载分块单列参考；2026-12-24 为文档模块调高阈值，原 200KB/15KB）。
4. `verify:docs-facts` — 文档事实：ADR 编号/索引/范围一致、任务卡索引与文件一一对应（活区 ≤ 3）、文档写死的首屏体积与实测一致、活文档体量上限。

全量门 `pnpm verify:full` = `verify` + `test:e2e`（含 axe / 视觉快照；`--bench` 可加基准），合入 main / 发版前必跑；CI 有独立 `rust` job（`cargo clippy --all-targets -- -D warnings` + `cargo test`：`note-local-db` 与 `note-desktop`）与 `e2e` job，发版默认包含 e2e 阶段。

独立命令：`pnpm test:e2e`（Playwright）、`pnpm test:bench`、`pnpm screenshot`、`pnpm desktop:release`、`pnpm selfhost*`。

## 6. 文档地图

```text
AGENTS.md（根）── 命令 · 红线 · 导航（Agent 与新人入口）
  ├─ docs/README.md ── 文档唯一索引（孤儿文档禁止）
  │   ├─ architecture/overview.md        本文件：架构总览与代码地图
  │   ├─ architecture/agent-iteration.md Agent 协作与可持续迭代架构（2027 · 为什么与判据）
  │   ├─ architecture/task-execution-flow.md  任务执行流程（S 快线 / M 标准 / L 复杂拆解与验收证据）
  │   ├─ spec-index.md ──► spec/Note-产品与技术方案-v3.0.md（主规格，按章节跳读）
  │   ├─ commands.md                     命令总表
  │   ├─ deploy.md / release.md          部署与发布
  │   ├─ product/invariants.md           体验不变量 E1–E10 与守卫位置
  │   ├─ design/visual-system.md         视觉系统「纸 · 墨 · 金」与样式文件地图
  │   ├─ adr/0001…0067                   架构决策记录
  │   ├─ tasks/README.md + tasks/*.md    任务卡索引（活区 ≤ 3 张）、模板与 `tasks/archive/*.md` 归档
  │   ├─ reports/ · metrics/ · M8-plan.md · ROADMAP.md
  │   └─ archive/                        历史归档（只读）
  └─ apps/*/AGENTS.md · packages/*/AGENTS.md   各子项目就近规则（≤ 60 行）
```

## 7. 架构决策索引

| ADR | 决策 |
|---|---|
| [0001](../adr/0001-worker-d1-r2-only.md) | Worker + D1 + R2 only（无 DO / KV，免费层） |
| [0002](../adr/0002-changes-append-only.md) | `changes` 追加式永不裁剪，旧 revision 按 TTL 清理 |
| [0003](../adr/0003-local-search-cjk-bigram.md) | 本地搜索 CJK bigram FTS + 精确后过滤（服务端无搜索） |
| [0004](../adr/0004-client-weekly-r2-backup.md) | 客户端每周逻辑备份分片上传 R2 |
| [0005](../adr/0005-desktop-local-mode-per-origin-db.md) | 桌面端本地模式按 origin 分库 |
| [0006](../adr/0006-explicit-cas-client-state-machine.md) | 显式 CAS 的客户端同步状态机与冲突副本 |
| [0007](../adr/0007-tag-metadata-in-settings.md) | 标签元数据（置顶/图标）存同步 settings |
| [0008](../adr/0008-sync-conflict-attachment-alignment.md) | 同步冲突与附件对齐 |
| [0009](../adr/0009-review-selection-and-local-prefs.md) | 每日回顾选卡与设备本地偏好 |
| [0010](../adr/0010-desktop-quick-capture.md) | 桌面快捷记录（托盘 / 全局快捷键 / 小窗 / 深链） |
| [0011](../adr/0011-saved-searches-in-settings.md) | 保存的搜索（主题）存同步 settings |
| [0012](../adr/0012-personal-api-token-and-capture.md) | 个人 API Token 与 capture / 只读最近 N 条（已废弃，ADR-0048） |
| [0013](../adr/0013-passkey-webauthn.md) | Passkey（WebAuthn）免密登录 |
| [0014](../adr/0014-voice-note-system-dictation.md) | 语音便签：系统听写优先、不存音频 |
| [0015](../adr/0015-local-related-notes.md) | 本机确定性向量卡片联想（可一键关闭） |
| [0016](../adr/0016-time-capsule.md) | 时间胶囊（协议 V2、`unlock_at`） |
| [0017](../adr/0017-engineering-organization.md) | 工程整理：web 分层目录、样式模块化、文档信息架构与新增守卫 |
| [0018](../adr/0018-rich-text-and-mentions.md) | 轻标记富文本与 @memo 提及（内容字符串内兼容扩展） |
| [0019](../adr/0019-macos-in-app-update.md) | macOS 应用内更新（Tauri updater + GitHub Releases） |
| [0020](../adr/0020-tag-order-in-tagmeta.md) | 标签同级自定义顺序写入 `tagMeta.order` |
| [0021](../adr/0021-editor-highlight-divider-edit-tools.md) | 编辑器增强：标签实时着色、`---` 分割线与卡片编辑态完整工具 |
| [0022](../adr/0022-first-screen-budget-and-web-layers.md) | 首屏预算按 manifest 入口静态闭包计算；Web 分层守卫与按需加载 |
| [0023](../adr/0023-sync-protocol-v3.md) | 协议 v3：快照首同步、changes 索引化与裁剪、批量整批原子裁决 |
| [0024](../adr/0024-one-time-pair-link-and-single-page-setup.md) | 一次性配对链接与单页 `/setup` 初始化 |
| [0025](../adr/0025-server-side-pbkdf2.md) | 认证简化为服务端 PBKDF2（移除客户端 Argon2id），CPU spike 记录 |
| [0026](../adr/0026-maintenance-cron.md) | 维护任务交给 Cloudflare Cron `*/10 * * * *` |
| [0027](../adr/0027-walk-serendipity-and-guide-seam.md) | 随机漫步升级：循迹 / 随缘双步法、可解释线索与大模型向导接缝 |
| [0028](../adr/0028-cognitive-map.md) | 认知地图：等高线地形、金色高地与本机解读，预留大模型命名/解读接缝 |
| [0029](../adr/0029-trash-purge.md) | 回收站彻底删除：`note.delete` 协议操作与服务端物理删除 |
| [0030](../adr/0030-learn-nine-lessons.md) | 学习 · 九讲：内置静态学习模块、学习体检与卡片桥接（进度仅本机） |
| [0031](../adr/0031-database-index-and-gc-optimization.md) | 数据库设计深度优化：按查询计划重建索引、GC 查询与写入热路径 |
| [0032](../adr/0032-llm-api-foundation.md) | 可选大语言模型 API 接入：设置入口、OpenAI 兼容客户端基础能力与漫步/地图按需入口 |
| [0033](../adr/0033-llm-annotation.md) | 「大模型批注」：批注内核（提示词 v2、沉默、最小片段、缓存 v2）与页边朱批、入口边界 |
| [0034](../adr/0034-weekly-annotation.md) | 周记批注（L2）：跨卡「看见 + 一问」、独立提示词与周快照缓存 |
| [0035](../adr/0035-sync-single-roundtrip.md) | 同步 P0：`POST /api/v1/sync` 单往返（push+pull 合一次请求，旧端点保留兼容） |
| [0036](../adr/0036-sync-outbox-and-planner.md) | 同步 P1：客户端统一出站批次 `outbox.ts` + Worker `PLANNERS` 处理器表（wire 形状不变） |
| [0037](../adr/0037-attachment-missing-receipt.md) | 同步 P2：附件缺失回执 `missing` 替代客户端 `isAttachmentReady` 前置选批 |
| [0038](../adr/0038-retire-passkey.md) | 下线 Passkey（WebAuthn）免密登录：密码登录为唯一登录方式，历史迁移保留 |
| [0039](../adr/0039-recall-events-and-review-feedback.md) | 回看事件账本（本机、上限截断）与每日回顾反馈：看过 / 跳过 / 写一句回应；节律与连续记录口径对齐 |
| [0040](../adr/0040-weekly-cover-and-lesson-bridge.md) | 每周重读覆盖优先（最近 3 周回顾过的让位）；探索利用桥接向量召回 + 关键词解释、练习卡 `学习/<讲名>` 标签、推荐参考体检弱项 |
| [0041](../adr/0041-walk-trails-and-map-window.md) | 漫步留痕（本机最近 10 程）与认知地图时间窗；地图解读缓存键并入提示词版本 |
| [0042](../adr/0042-walk-recent-trails-resume.md) | 收步页列出最近几程并可从旧程续走：留痕还原为起点 + 随缘步，缺失笔记跳过 |
| [0043](../adr/0043-stats-recall-section.md) | 统计页「回看」分区：从本机回看事件聚合本周 / 本月的回顾天数、重读张数、回应、漫步步数与练习次数 |
| [0044](../adr/0044-walk-write-back-and-annotation-cue.md) | 收步写卡（写一张 / 把这一问带回回顾）与单卡批注缓存键并入漫步边线索 |
| [0045](../adr/0045-map-fallow-and-review-scope.md) | 认知地图荒高地标记、拆出 `MapRegionPanel` 与「把这片当今天的回顾范围」 |
| [0046](../adr/0046-question-ledger.md) | 问句台账：本机汇总卡内问号与批注一问，回顾里提示旧问句，回应后标记已回应 |
| [0047](../adr/0047-sync-feedback-and-backlog.md) | 同步反馈与积压加速：仅收敛时写 `lastSyncAt`、中断原因、每轮进度回调与积压时批量临时放大（上限 50 内） |
| [0048](../adr/0048-retire-api-token.md) | 下架连接令牌（个人 API Token 与 capture / 只读最近 N 条开放接口）：移除入口与服务端路由，历史迁移保留 |
| [0049](../adr/0049-knowledge-base-docs.md) | 知识库文档为一等实体（文档区例外）：入口与路由、文档↔卡片/文档语义、文档富文本粘贴与卡片纯文本并行的规则修订、写作体验原则 |
| [0050](../adr/0050-knowledge-base-docs-data-sync.md) | 知识库文档数据模型与同步协议：`0008_docs.sql`（knowledge_bases/docs/attachments.doc_id）、本地 v7/docs_fts/doc_history、kb.put/doc.put/doc.delete/kb.delete、能力协商与一次性文档快照、冲突副本与限额；服务端零解析/无历史/diff3 |
| [0051](../adr/0051-knowledge-base-docs-render-paste.md) | 文档渲染管线与安全边界：`unified/remark → mdast → React`、无 `dangerouslySetInnerHTML`、URL 白名单与原始 HTML 降级、外链图点击加载；HTML→白名单→mdast→Markdown 粘贴（`⌘⇧V` 纯文本退路）、三 MIME 复制、恶意样本回归门 |
| [0052](../adr/0052-knowledge-base-docs-editor-writing.md) | 编辑器选型与保真契约、写作模式与本机历史：Milkdown 核心自绘 UI + CodeMirror 6、golden 语料与 `preserveSource`、chunk 预算；专注/打字机/段落聚焦、查找替换与快捷键作用域（`⌘/` 不加速查）、历史 diff/命名/恢复、树撤销与排序偏好 |
| [0053](../adr/0053-unified-icon-palette.md) | 统一应用图标字典：`DOC_ICONS` 扩至 48 个预设白名单（兼容加值扩展），与标签共用同一字典与 `IconPicker`；标签保留自定义输入，知识库/文档仅预设 |
| [0054](../adr/0054-docs-db-index-and-cleanup-optimization.md) | 文档域数据库优化：重建服务端/本地知识库·文档·附件 GC 索引并删除未命中索引；账号注销清理文档表、用量计入文档；本地文档历史按 bytes 列与增量裁剪优化写入 |
| [0055](../adr/0055-local-related-hybrid-signals.md) | 本机联想升级 2048 维混合特征（标签/书名提权、虚词降权）与可解释共同线索；设置 › 智能去 Hero 改干净分组、「试一试」三模式、大模型平铺表单缺项提示与预览文案对齐 |
| [0056](../adr/0056-thinking-tools-library.md) | 「探索利用」改版为「思维工具」：内置《现代思维工具 100 讲》9 板块 99 讲静态武器库（卷首/尾声/延伸阅读），九讲降为学习教育子类目；复用 `#/learn` 路由与本机进度，配图 webp 不进 PWA 预缓存；增补「基本世界观 · 地基」页（`#/learn/diji`）与 02–09 板块脉络页（`#/learn/deep/<板块>`），99 讲只留正文（去图/去解读尾注），附录《思考的框架》与全部配图已移除 |
| [0057](../adr/0057-inline-format-whitelist.md) | 文档行内格式白名单：下划线 `<u>`、字体颜色 `<span style="color:#…">`、背景颜色 `<span style="background-color:#…">` 三种内联 HTML 作为 Markdown 支持子集，阅读/编辑/粘贴/复制/导出同源；其余原始 HTML 行为不变，不改协议与表结构 |
| [0058](../adr/0058-doc-ai-draft-write-boundary.md) | 文档 AI 起草（写入类）边界：入口就绪才渲染、首次预览、diff 预览后显式替换 / 追加、只作用于选区或文末、进编辑器撤销栈可 ⌘Z、不缓存结果、不改协议与服务端 |
| [0059](../adr/0059-desktop-single-instance-windows.md) | Windows 单实例与深链唤醒：新增 Rust 依赖 `tauri-plugin-single-instance`（`deep-link` feature，注册在最前），第二实例参数交给现有深链处理并聚焦主窗；不进入 Web 产物、不改协议与数据库 |
| [0060](../adr/0060-ai-request-stop-waiting.md) | AI 请求「停止」= 停止等待：界面退出等待并作废在途回调，网络请求在后台跑完照常记用量并写缓存；停止后再次动作优先命中缓存，不新增错误码、不改协议 |
| [0061](../adr/0061-docs-export-backup-restore.md) | 知识库与文档纳入本地导出 ZIP、每周 R2 备份与恢复：格式只增不改（`knowledge-bases.json` / `docs.json` / `kb`·`doc` 备份行），旧备份兼容，清空文案与导入预览如实 |
| [0062](../adr/0062-login-rate-limit-pbkdf2-decision.md) | 登录失败按 IP 限流（15 分钟 10 次，复用 `setup_state`），保持服务端 PBKDF2-SHA256 100k 迭代，SECURITY.md 回写现行实现 |
| [0063](../adr/0063-block-alignment.md) | 段落 / 标题对齐：块尾隐藏标记 `<!--align:center|right|justify-->`，阅读 / 编辑 / 粘贴 / 复制同源；字体颜色色板改为 A 字形色块 |
| [0064](../adr/0064-card-doc-bridge-local-progress-stats.md) | 2026-12 体验调整：卡片 `doc:` 回链与摘卡 / 从卡片起文；本机进度随导出备份 ZIP（不进同步）；统计回看前置、今日签双面、连续与成长降权 |
| [0065](../adr/0065-recall-hub-four-nav-groups.md) | 一级导航四组收敛（记录 / 回看 / 书写 / 思考，分组可折叠）；回看台单入口与页顶时间镜头条已于 2026-12-31 回退为「回看」组五项平级入口，旧路由与深链保留 |
| [0066](../adr/0066-sync-reset-preserve-local.md) | 同步重置不清空本地（保留 dirty / 待发，快照完整后再对账清理干净副本）；登录失效显式提示与下一步动作；分阶段同步进度 |
| [0067](../adr/0067-android-mobile-shell.md) | Android 客户端：独立 `apps/mobile`（Tauri 2 Android）移动壳 + 前端运行时能力层（新增 `android` 平台）；底部输入坞 + 全屏输入面板；自签名 APK 经 GitHub Release 分发（不走商店） |

## 8. 工程配置与依赖治理

| 关注点 | 约定 | 落点 |
|---|---|---|
| 第三方依赖版本 | 多包共用依赖只在 `catalog` 写精确版本，包内用 `catalog:` 引用，禁止各包各写 `^` 范围造成漂移 | `pnpm-workspace.yaml`、各 `package.json` |
| 包自包含 | 每个包的 `typecheck` / `test` 所需的 `typescript`、`vitest`、`@types/node` 在本包 `devDependencies` 显式声明；根不提供可继承的 bin，缺少声明会直接失败 | `packages/*/package.json`、`apps/*/package.json` |
| 树摇与导出 | 纯库包（core / db / sync / local-db）声明 `"sideEffects": false`；导出走 `exports` 指向 `src/index.ts`，应用只从入口导入 | 各库 `package.json` |
| Turbo 缓存正确性 | `globalDependencies` 锁定 `tsconfig.base.json` / workspace 配置；`build` 的 `inputs` 额外覆盖根 `package.json`、`CHANGELOG.md`（Vite 插件会读取并复制进 `dist/`）与 `packages/*/src/**`（上游源码变更必须让 Web 构建缓存失效） | `turbo.json` |
| CI 缓存 | GitHub Actions 缓存 `.turbo`（键含 lockfile / turbo / tsconfig / workspace 配置），关闭遥测 | `.github/workflows/ci.yml` |
| 构建产物卫生 | `*.tsbuildinfo`、`dist/`、`.turbo/`、`target/` 不入库 | `.gitignore` |
