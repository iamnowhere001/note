# ADR-0017 · 工程整理：Web 分层目录、样式模块化、文档信息架构与守卫补强

状态：采纳（2026-12-20，工程整理任务 M9-01）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
M0–M8 把功能面补齐后，`apps/web/src` 根目录平铺了 113 个源码文件（124 个非测试模块 + 43 个测试），`styles.css` 单文件 3132 行，文档散落在仓库根（108KB 主规格与 24KB 协作架构文档）且存在漂移：`spec-index.md` 行号整体偏 1、ROADMAP §0 仍写着 M5 之前的「玩具阶段」判断、`apps/web/AGENTS.md` 仍写「单文件 ≤ 400 行」与 14 个旧测试名、无 CI 工作流、`mirror-store.ts` 因一个字面 NUL 字节被 Git 当二进制（diff/评审失效）。目标是在**不改任何运行时行为、协议、schema 与 UI 呈现**的前提下，降低理解与维护成本，并让文档漂移可被守卫拦截。

## 决策
1. **`apps/web/src` 按层分目录**（根只留 `main.tsx` `App.tsx` `types.ts` `styles.css` `vite-env.d.ts`）：
   - `app/`（装配：bootstrap/router/desktop/tauri/pwa/settingsActions/desktopMerge）
   - `api/`（Worker 通道与鉴权：api/authParams/passkey/desktopToken）
   - `store/`（持久化：store/store-sqlite/store-desktop/mirror-store/sqlite-worker/sqlite-protocol/worker-client/web-store/snapshot/localSearch/backupRunner）
   - `domain/{notes,search,tags,review,transfer,prefs}/`（无 DOM/React/IO 的纯逻辑与类型）
   - `design/`（唯一真源：tokens/copy/settingsCopy）、`hooks/`（12 个 `use*`）、`styles/`（CSS 模块）
   - `components/` `views/` `capture/` 保持原目录与原文件名；测试与实现同目录成对迁移。
   - 依赖方向：`app/components/views/capture → hooks → store/api/domain/design`，`domain` 不反向依赖外层。
2. **`styles.css` 拆为 12 个模块**（`styles/{tokens,base,foundation,sidebar,composer,conflicts,cards,overlays,views,settings,utilities,desktop}.css`），入口只做 `@import 'tailwindcss'` 后按序 `@import './styles/*.css'`；每个组件模块各自持有 `@layer components { … }` 块。验收以「拆分前后构建产物 CSS 哈希完全一致」为准。
3. **修复 `store/mirror-store.ts` 的字面 NUL 字节**为转义 `\u0000`（运行时字符串不变），让文件恢复为文本 diff。
4. **文档信息架构**：
   - 新增 `docs/architecture/overview.md`（架构总览、分层依赖、数据流、扩展指南、质量门、文档地图、ADR 索引）与 `docs/commands.md`（命令总表）作为「现状/命令」的唯一出处；
   - 根目录 `Note-产品与技术方案-v3.0.md` → `docs/spec/…`，`Note-Agent协作开发与可持续迭代架构.md` → `docs/architecture/agent-iteration.md`（顶部注明其「初始设想」定位）；
   - 重写根 `README.md`（用状态表取代 1000 字「当前进度」段落）、`docs/ROADMAP.md`（一页速览/待验证缺口/待办优先级/里程碑状态）、`docs/README.md`（索引 + 关键约定速查）、`apps/web/AGENTS.md`（分层地图与守卫）、根 `AGENTS.md`（导航/红线同步新路径）；
   - 修正 `docs/spec-index.md` 行号（与 980 行主规格逐条对齐）、`docs/design/visual-system.md`（样式文件地图 + 实测体积 14.0KB / 172.2KB）、`docs/product/invariants.md` 等活文档路径；ADR/任务卡/报告中的源码路径批量同步（只改路径字符串，不改语义）；`docs/tasks/README.md` 索引按卡号排序。
5. **守卫补强（只增不减，不放宽任何既有阈值）**，`scripts/verify/guards.mjs` 新增三项：
   - `BINARY_SOURCE`：`packages/ apps/ scripts/` 下文本文件出现 NUL 等控制字符即失败；
   - `DOC_LINK`：`docs/**/*.md` 与根/应用级约定文档的相对 Markdown 链接失效即失败；
   - `SPEC_INDEX_STALE`：`docs/spec-index.md` 的 `§x（行号）` 不再指向对应章节标题即失败。
   - `RAW_COLOR` 的修复提示路径改为 `apps/web/src/design/tokens.ts`。
6. **CI 与 CODEOWNERS**：新增 `.github/workflows/ci.yml`（push/PR 跑 `pnpm verify`，Node 24 + pnpm 12.30.1 + 缓存），补齐 CONTRIBUTING 里「CI 会拦截」的承诺；`.github/CODEOWNERS` 的占位 `@owner` 改为仓库属主 `@iamnowhere001`，并把 `tokens.ts`/`copy.ts` 的路径更新到 `apps/web/src/design/`。

## 与既有约定 / 文档的偏差
- `scripts/verify/*` 属「需维护者批准」范围：本次仅**新增**三条守卫、不放宽阈值、不删测试；已单独列出供维护者复核，若不需要可单独撤销第 5 条。
- 未改动任何协议、schema、状态机、UI 呈现与依赖版本；`pnpm-lock.yaml` 未动。
- 未把 `deploy/`（23k 行生成物）或 CSS 文件行数纳入守卫；`styles/settings.css` 仍有 716 行，按界面区域独立成文件即可，后续如需再拆按「左侧导航 / 右侧分组」切开。

## 后果
- 113 个文件移动 + 248 处导入路径自动改写（含动态 `import()`、`new URL('./sqlite-worker.ts', import.meta.url)`、`vi.mock` 与跨包相对路径）；`pnpm verify` 全绿，构建产物 JS gzip 与拆分前同为 172.2KB、CSS 哈希不变。
- `docs/spec-index.md` 与主规格、文档链接以后由 `verify:guards` 持续校验；移动/重命名文档时守卫会立刻报出断链。
- 新功能按 `docs/architecture/overview.md` §2 的层与 §4 的落点表放代码；`domain/*` 新增模块需自带同目录测试。
- 打开旧分支上的 PR 时，`apps/web/src` 路径需要对齐新目录（一次性机械冲突）。