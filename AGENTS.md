# note · Agent 指南

一句话：本地优先、单账号、BYOC Cloudflare 免费层的卡片笔记（开源，单人 + Agent 迭代）。
先读 `docs/README.md` 找文档入口；不要整读 lockfile、`dist/`、`node_modules/`、v3.0 主文档、`CHANGELOG.md`（只读顶部 `## [Unreleased]`）。

## 开工前（先定档，再动手）

完整流程见 `docs/architecture/task-execution-flow.md`；档位拿不准就往上一档。

| 档位 | 何时用 | 必须做 | 不必做 |
|---|---|---|---|
| **S 快修** | ≤ 3 文件且 ≤ 100 行、单一目的、可逆；**或**同类机械改动（文案键值 / 注释 / token 数值 / 样式数值 / 格式化 / 图标路径）≤ 10 文件且 ≤ 150 行、零逻辑变更；不碰协议 / schema / 状态机 / 迁移 / 依赖 / 新路由 / 新界面状态 / 共享层单点 | 按改动类型跑最小验证集（流程 §3，`verify:guards` 必跑）；UI 按 §4 U1 取证 | 任务卡、ADR、`close-card`、`pnpm verify`、`pnpm check`（纯文档 / 纯 `.css` / 纯文案未新增键） |
| **M 标准**（默认） | 单个可验收增量，预计 4–12 文件、100–500 行；改了共享层单点（`design/tokens.ts` / `store/` / `api/` / `domain/*` 公共导出 / `copy.ts` 公共键 / `App.tsx`）即使 ≤ 3 文件也走 M；机械批量改动即使超 12 文件也留 M | 建卡（3–6 条可测验收）→ 红→绿 → 按 §3 选验证集 → `pnpm verify`（T2–T4 未碰共享层可裁剪并记一行）→ `close-card` | 无关领域门（不碰 Rust 不跑 `test:desktop` / `test:contract`，不碰同步不跑 `test:sync`） |
| **L 复杂** | 触碰协议 / schema / 迁移 / 同步 / 鉴权 / 备份 / 首屏预算；跨 ≥ 2 模块或层；≥ 3 个独立目标；> 12 文件或 > 500 行；需主观视觉验收或设计取舍 | 先写 ADR（如需）+ 卡内「拆解与依赖」→ 逐子目标实现与验证 → 状态矩阵与相关 E2E 实跑 → `pnpm verify` + `pnpm verify:full` → 每条验收写「验收证据」→ `close-card` | 裁剪验证（L 不裁） |

**验证按改动类型裁剪**（流程 §3–§4）：文档 → `verify:docs-facts`；文案 → `verify:ux`；样式微调 → 相关场景截图（U1，2–3 张）；版式 / 协调性 → 全 3 profile 截图 + `ui:audit`（U2）；逻辑 → 红绿单测 + `check` + `test:e2e:affected`。裁剪不免除红线，裁掉的步骤写一行记录。

1. 读本文件 → 按上表定档 → 只加载当前档位需要的上下文：S 读目标文件与相邻测试；M 读任务卡 + 包/应用 `AGENTS.md`；L 再加设计文档对应章节、相关 ADR、`docs/architecture/overview.md` 对应层。查规格先看 `docs/spec-index.md` 按章节跳读。
2. M / L 把任务卡的验收清单与拆解复制进计划；一次只做一张卡，不顺手改无关模块。卡完成后 `pnpm close-card` 自动移入 `docs/tasks/archive/`（活区 ≤ 3 张）；S 不建卡。
3. 测试分级：`core` / `sync` / `worker` / 协议与状态机改动先写失败测试（红）→ 最小实现（绿）；纯 UI 样式、文案、视觉、桌面布局卡允许先实现后补测试/截图，但 UI 改动必须有截图或 E2E 证据（按 §4 U1/U2/U3 取证），L 档 UI 必须实跑相关 E2E。迭代中只跑单文件测试（`pnpm --filter @note/web exec vitest run <路径>`）与 `pnpm check`；收尾按 §3 选验证集（S 不跑 `verify`；M 跑 `verify` 或按 §3 裁剪；L 跑 `verify` + `verify:full`）。
4. 升档与收尾：范围涨过当前档位（S 超 3 文件 / 100 行、M 超 12 文件 / 500 行或出现 ≥ 3 个独立目标）先停下补卡 / 补拆解再继续；每条验收必须有可复现证据（测试名 / E2E 用例 / 截图 + 视口主题 / 命令结果），无证据不勾选；偏差与已知缺口如实写卡尾。

## 命令（提交前必须全绿；完整总表见 `docs/commands.md`）

| 命令 | 作用 |
|---|---|
| `pnpm check` | Turbo：全部包 typecheck + 单测（输出已静音，只显失败；反馈 ≤ 15s） |
| `pnpm test:sync` | Worker 集成同步收敛用例（状态机单测已在 `check` 里跑） |
| `pnpm test:contract` | LocalDb TS/WASM + Rust 契约测试（无可用 cargo 时明确跳过） |
| `pnpm verify:ux` | 色板对比度 + 文案快照（已并入 `check`，独立复跑用） |
| `pnpm verify:budget` | 首屏 JS/CSS gzip 预算（需先 `pnpm build`） |
| `pnpm verify` | 守卫 + 全部测试 + 构建 + 预算 + 文档事实（并行质量门）；**提交前完成标准** |
| `pnpm verify:scoped` | 按 git diff 裁剪的质量门（`--scope auto`）：跳过与改动无关的步骤并打印裁剪记录，`--list` 只预览；默认 `verify` 仍全量 |
| `pnpm verify:full` | `verify` + E2E（含 axe / 视觉）；`--bench` 加基准；**合入 main / 发版前必跑**（CI 有独立 e2e job；发版默认含 E2E） |
| `pnpm test:e2e:affected [--list]` | 只跑受本次改动影响的 E2E（diff → 规则映射 + 冒烟 critical-path / a11y）；全量 `test:e2e` 仍是发版前兜底 |
| `pnpm release <patch\|minor\|major\|x.y.z>` | 一键发版（版本号/CHANGELOG/verify/deploy/commit/tag/桌面构建/GitHub Release，`--dry-run` 预览，见 `docs/release.md`） |
| `pnpm close-card <卡ID>` | 收尾：任务卡尾注 + 索引状态 + CHANGELOG 用户语言条目（未勾验收会拒绝，`--force` 记偏差；`--dry-run` 预览） |
| `pnpm metrics` / `pnpm hooks:install` | 自动生成度量日志（`--week` 生成近 7 天摘要）/ 启用 commit-msg 钩子 |
| `pnpm ui:audit [路由…] [--list]` | UI 体验机检（桌面 + 移动）：axe serious/critical、横向溢出非零退出；命中区 / reduced-motion 提示；新 UI 卡附输出摘要 |
| `pnpm screenshot [场景…]` | headless Chromium 截图到 `.screenshots/<run>/`（home/menu/search/settings/stats/tag，默认全部） |
| `pnpm format:changed` | 只对本次改动文件跑 Prettier `--write`（不整仓格式化） |
| `pnpm adr:review` | 月度 ADR 复审清单（缺复审 / 到期 / 90 天未改 / 保护文件热点）→ `.metrics/adr-review.md`，结论三选一：保留 / 更新 / 废弃 |
| `pnpm dev` / `pnpm dev:web` / `pnpm dev:worker` | 本地开发（写代码开 Vite `http://localhost:5173`，代理 `/api` → `127.0.0.1:8787`；8787 托管的是 `apps/web/dist` 构建产物） |

## 目录导航

| 路径 | 职责 | 规格 / 索引 |
|---|---|---|
| `packages/core` | 协议类型、Zod schema、标签解析、搜索索引/查询、时间、合并、回顾选卡、联想（纯函数） | 按 `docs/spec-index.md` 查 v3.0 |
| `packages/db` | 服务端 D1 迁移 SQL + 本地 SQLite schema（无 ORM） | §6.1 |
| `packages/local-db` | sqlite-wasm `LocalDb implements NoteStore`、迁移、标签/FTS、Rust 版实现与契约测试 | §5.6、ADR-0005 |
| `packages/sync` | `NoteStore` 端口、`SyncEngine`（push/pull/退避/冲突应用）、`apply.ts` | §6.3–6.8 |
| `apps/worker` | Hono Worker：`/api/v1/*`、D1/R2、鉴权、维护、备份；`src/test/` 用 node:sqlite 模拟 D1 | §5.7 |
| `apps/web` | React 19 + Vite + Tailwind 4 客户端；`src/` 分层：`app/ api/ store/ domain/{notes,search,tags,review,transfer,prefs}/ design/ hooks/ components/ views/ capture/ styles/` | `docs/architecture/overview.md` §2 |
| `apps/desktop` | Tauri 2 壳 + Rust LocalDb（复用 `apps/web/dist`） | `apps/desktop/AGENTS.md` |
| `docs/` | 索引、架构总览、规格、ADR、体验不变量、任务卡、度量 | `docs/README.md` |
| `scripts/verify` | 红线守卫与预算脚本（改动需人工批准） | 本文件红线 |

## 红线（违反即打回，`pnpm verify:guards` 会拦截一部分）

- **单文件 ≤ 600 行（`*.test.ts` / `*.spec.ts` 与 Rust `tests/` 目录豁免；`.rs` 同受守卫扫描）**；超了按职责拆模块，不加注释硬撑。函数保持短小、纯逻辑可单测。
- **不把计算搬进 Worker**：搜索、标签、备份打包、清理编排只在客户端；服务端没有 FTS/`search_text`/`tags`/`note_tags`/`user_id`。
- **不改历史迁移**；改表必须带迁移与测试；协议只增可选字段，破坏性变更升版本并让旧客户端得到 426。
- **不加 `any`、`@ts-ignore`、`skip`/`only`**；不删/不改测试凑绿。
- **格式棘轮**：新增文件与原本已符合 Prettier 的文件（commit-msg 钩子拦截），改动后必须 `prettier --check` 通过；存量未格式化文件不强制一次改完，可用 `pnpm format:changed` 只格式化本次改动。
- **不新增运行时依赖**（先在 PR 写明 KB 与 CPU 影响）；lockfile 已锁定精确版本。
- **依赖版本单一来源 + 包自包含**：多包共用的第三方依赖只在 `pnpm-workspace.yaml` 的 `catalog` 锁定精确版本，包内写 `catalog:`；每个包显式声明自己用到的 `devDependencies`（`typescript` / `vitest` / `@types/node`），不依赖根提升；`*.tsbuildinfo` 不入库。
- **依赖方向**：`core ← db ← sync ← apps`；`core`/`sync` 禁止 import DOM、React、Hono、Tauri、Cloudflare SDK 或 `node:*`。`apps/web` 内部只允许「外层 → 内层」：`app/components/views/capture → hooks → store/api/domain/design`。
- **UI 不等网络**：发送/编辑/置顶/删除只写本地库，同步在后台追；同步失败不打断输入。
- **流程产物可验证**：`CHANGELOG.md` 的 Unreleased 只写用户可感知的一句话（`pnpm close-card --changelog` 校验，不写路径 / 测试 / 验证 / 偏差）；工程细节只进任务卡尾注。提交前先 `pnpm hooks:install`（commit-msg 守卫：单卡、提交归因、A2 审批痕迹、禁入库路径、`deploy/` 仅发版、ADR 先于实现；不限制单提交的文件数 / 行数）。
- **提交归因**：`feat` / `fix` / `perf` / `refactor` 提交信息必须带任务卡号（`M\d+-\d+`）或 `[S]` 快线标记（仅 ≤ 3 文件且 ≤ 100 行的可逆小改）；改动 `scripts/verify/*` 或 `docs/spec/*` 必须带 `A2-approved: <批准说明>`；`fix` 提交还必须带回归测试改动，或在提交信息写明 `无需回归: <原因>`。
- **文案只从 `apps/web/src/design/copy.ts` 取**（设置专属在 `settingsCopy.ts`），不用技术错误码；不弹「保存成功/同步成功」类 Toast（E9）。
- **文案克制、去废话**：界面上已经看得见的信息（运行平台、当前页面 / 状态标题、按钮本身）不再用文字重复；同一条说明只出现一处；说明句只补用户看不到的差异或下一步，不写解释性套话与自我说明（E4）。
- **颜色只从 `apps/web/src/design/tokens.ts` 同步生成的 `styles/tokens.css` CSS 变量取**；组件/视图里禁止裸十六进制色；样式按界面区域写在 `apps/web/src/styles/*.css`。
- **不新增零散样式**：样式不新写零散 px（≤ 2px 豁免）与 `!important`，不手写裸 `<select>`，无 `className` 的 `<button>` / `<select>` 禁止（`verify:guards` 棘轮，基线 `scripts/verify/style-budget-allow.json` 只许减）。**UI 卡先写视觉目标（参考图 + 3 个具体点），交付前 `pnpm screenshot` 看图自评并附截图证据，同时附 `pnpm ui:audit` 输出摘要**（`docs/design/ui-checklist.md`）。
- **文本源文件不得出现控制字符 / NUL 字节**（`verify:guards` 拦截，避免 Git 把源码当二进制）；文档相对链接必须有效、`spec-index.md` 行号必须指向对应章节。
- **协议、schema、状态机语义改动**：先写 ADR + 先改测试，再改实现（commit-msg 守卫校验：新 ADR 必须独立 `docs(adr):` 提交并先于引用它的实现提交）。

## 体验不变量（E1–E10）

完整表见 `docs/product/invariants.md`；每条都有守卫位置。新增状态必须同时补：文案、空/错误/离线态、对比度、键盘可达。

## 自治分级（何时停下来问人）

| 级 | 含义 | 范围 |
|---|---|---|
| **A0 自主** | 直接做完、事后汇报 | S 快线可逆小改：文案、样式、测试、文档、内部重构（≤ 3 文件且 ≤ 100 行） |
| **A1 执行后知会** | 建卡 / 记录后自行完成 | M 档单模块增量、L 档仓内可回滚重构（带任务卡、验收证据与 `verify` / `verify:full`） |
| **A2 先停等人批** | 提交信息写 `A2-approved: <批准说明>` 才放行 | 协议 / schema / 状态机 / 迁移、新运行时依赖、删改测试或放宽阈值、**预算 / 阈值上调**、**发布 / 部署 / 对外动作**、不可逆数据操作、产品边界与宪章、L 档动工前的关键设计取舍 |

- 钩子强制：`scripts/verify/*` 与 `docs/spec/*` 改动缺 `A2-approved:` 会被 commit-msg 拦截；发布 / 部署 / 删除等 A2 动作即使在全访问模式下也要先问人。
- 不必停（A0 / A1，写进任务卡「实际改动与偏差」）：文件拆分/同层目录整理、同页面顺手修的样式/文案、文档与代码不一致时以代码+测试为准。

## 模型分层（E3）

- 决策、方案取舍、评审、复杂调试用强模型；样板代码、文案、格式化、机械重构用中 / 便宜模型。（成本自报已按 [`agent-iteration.md`](docs/architecture/agent-iteration.md) P1 判死，不再要求卡头填写。）

## 环境与工具

- Node ≥ 24（当前 26.x），pnpm 12.30.1；Rust stable 1.100.1（`~/.cargo/bin`）+ `@tauri-apps/cli` 2.13.0（无可用 cargo 的机器上 `test:contract` 会明确跳过，不要假装通过）。本机 `~/.cargo/config.toml` 配置了 USTC crates 稀疏镜像。
- 若 `pnpm: command not found`：先 `corepack enable pnpm`，或临时用 `corepack pnpm …` / 把 `corepack` 所在目录的同名 shim 加进 `PATH`。
- Web 端本地库：`apps/web/src/app/bootstrap.ts` 启动 SQLite Worker（OPFS sahpool）→ `store/store-sqlite.ts`（主线程内存镜像 + 写后队列）；`store/store.ts` 为不支持 OPFS 时的明确回退；接口保持 `NoteStore` 不变。桌面端（`apps/desktop`）复用同一前端，`bootstrap.ts` 检测 Tauri 走 `store/store-desktop.ts`（`db_init/db_exec/db_search`，本地模式 origin=`local`，不发网络请求）。
- Rust/Tauri 构建产物统一在仓库根 `target/`（`.cargo/config.toml`），不要放进 `apps/*/target` 或 `packages/*/target`（会被守卫当源码扫描）。
- 测试与实现同目录（`xxx.test.ts` 紧邻 `xxx.ts`）；测试用中文行为句命名（测试名即规格）；Worker 测试用 `apps/worker/src/test/node-d1.ts`（node:sqlite 适配 D1）。
- `.wrangler/`、`dist/`、`node_modules/`、`deploy/`（生成物）是生成物，不手改、不整读。