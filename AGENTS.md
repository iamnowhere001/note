# note · Agent 指南

一句话：本地优先、单账号、BYOC Cloudflare 免费层的卡片笔记（开源，单人 + Agent 迭代）。
先读 `docs/README.md` 找当前任务卡；不要整读 lockfile、`dist/`、`node_modules/`、v3.0 主文档、`CHANGELOG.md`（只读顶部 `## [Unreleased]`）。

## 开工前（3 步）

1. 读本文件 → 当前任务卡 `docs/tasks/<ID>-<slug>.md` → 对应包/应用的 `AGENTS.md`；查规格先看 `docs/spec-index.md` 按章节跳读。
2. 把任务卡的验收清单复制进你的计划；一次只做一张卡，不顺手改无关模块。
3. 测试分级：`core` / `sync` / `worker` / 协议与状态机改动先写失败测试（红）→ 最小实现（绿）；纯 UI 样式、文案、视觉、桌面布局卡允许先实现后补测试/截图。迭代中跑单文件测试（`pnpm --filter @note/web exec vitest run src/view.test.ts`），提交前跑 `pnpm verify`，收尾跑 `pnpm close-card <卡ID> --summary "…"`。

## 命令（提交前必须全绿）

| 命令 | 作用 |
|---|---|
| `pnpm check` | Turbo：全部包 typecheck + 单测（输出已静音，只显失败；反馈 ≤ 15s） |
| `pnpm test:sync` | Worker 集成同步收敛用例（状态机单测已在 `check` 里跑） |
| `pnpm test:contract` | LocalDb Rust 契约测试（无可用 cargo 时明确跳过） |
| `pnpm test:worker` | 仅 Worker 测试（`check` 已含，排障用） |
| `pnpm verify:ux` | 色板对比度 + 文案快照（已并入 `check`，独立复跑用） |
| `pnpm verify:budget` | 首屏 JS/CSS gzip 预算（需先 `pnpm build`） |
| `pnpm verify` | 守卫 + 全部测试 + 构建 + 预算；**唯一完成标准** |
| `pnpm close-card <卡ID>` | 收尾：任务卡尾注 + 索引状态 + CHANGELOG Unreleased（`--dry-run` 预览） |
| `pnpm screenshot [场景…]` | headless Chromium 截图到 `.screenshots/<run>/`（场景：home/menu/search/settings/stats，默认全部） |
| `pnpm dev:web` / `pnpm dev:worker` | 本地开发（Vite 代理 `/api` → `127.0.0.1:8787`） |

## 目录导航

| 路径 | 职责 | 规格 |
|---|---|---|
| `packages/core` | 协议类型、Zod schema、标签解析、搜索索引/查询、时间、合并、回顾选卡（纯函数） | 按 `spec-index.md` 查 v3.0 |
| `packages/db` | 服务端 D1 迁移 SQL + 本地 SQLite schema（无 ORM） | §6.1 |
| `packages/local-db` | sqlite-wasm `LocalDb implements NoteStore`、迁移、标签/FTS、契约测试 | §5.6、ADR-0005 |
| `packages/sync` | `NoteStore` 端口、`SyncEngine`（push/pull/退避/冲突应用）、`apply.ts` | §6.3–6.8 |
| `apps/worker` | Hono Worker：`/api/v1/*`、D1/R2、鉴权、维护、备份；`src/test/` 用 node:sqlite 模拟 D1 | §5.7 |
| `apps/web` | React 19 + Vite + Tailwind 4 客户端；本地库为 sqlite-wasm OPFS + 回退 | §3、§4 |
| `docs/` | 索引、ADR、体验不变量、任务卡、度量日志 | `docs/README.md` |
| `scripts/verify` | 红线守卫与预算脚本（改动需人工批准） | 本文件红线 |

## 红线（违反即打回，`pnpm verify:guards` 会拦截一部分）

- **单文件 ≤ 600 行（`*.test.ts` / `*.spec.ts` 豁免）**；超了按职责拆模块，不加注释硬撑。函数保持短小、纯逻辑可单测。
- **不把计算搬进 Worker**：搜索、标签、备份打包、清理编排只在客户端；服务端没有 FTS/`search_text`/`tags`/`note_tags`/`user_id`。
- **不改历史迁移**；改表必须带迁移与测试；协议只增可选字段，破坏性变更升版本并让旧客户端得到 426。
- **不加 `any`、`@ts-ignore`、`skip`/`only`**；不删/不改测试凑绿。
- **不新增运行时依赖**（先在 PR 写明 KB 与 CPU 影响）；lockfile 已锁定精确版本。
- **依赖方向**：`core ← db ← sync ← apps`；`core`/`sync` 禁止 import DOM、React、Hono、Tauri、Cloudflare SDK 或 `node:*`。
- **UI 不等网络**：发送/编辑/置顶/删除只写本地库，同步在后台追；同步失败不打断输入。
- **文案只从 `apps/web/src/copy.ts` 取**，不用技术错误码；不弹「保存成功/同步成功」类 Toast（E9）。
- **颜色只从 `apps/web/src/tokens.ts` 生成的 CSS 变量取**；组件里禁止裸十六进制色。
- **协议、schema、状态机语义改动**：先写 ADR + 先改测试，再改实现。

## 体验不变量（E1–E10）

完整表见 `docs/product/invariants.md`；每条都有守卫位置。新增状态必须同时补：文案、空/错误/离线态、对比度、键盘可达。

## 何时停下来问人

- **必须停**：新增运行时依赖；产品范围变化；协议/数据模型/状态机语义变更；需要删除或放宽测试、改 `scripts/verify/*` 阈值；不可逆的数据操作。
- **不必停（自行决策并写进任务卡「实际改动与偏差」）**：文件拆分、同页面顺手修的样式/文案、≤ 3 个文件且 ≤ 100 行的可逆小扩展、文档与代码不一致时以代码+测试为准。

## 环境与工具

- Node ≥ 24（当前 26.x），pnpm 12.30.1；Rust stable 1.100.1（`~/.cargo/bin`）+ `@tauri-apps/cli` 2.13.0（无可用 cargo 的机器上 `test:contract` 会明确跳过，不要假装通过）。本机 `~/.cargo/config.toml` 配置了 USTC crates 稀疏镜像。
- 若 `pnpm: command not found`：先 `corepack enable pnpm`，或临时用 `corepack pnpm …` / 把 `corepack` 所在目录的同名 shim 加进 `PATH`。
- Web 端本地库：`apps/web/src/bootstrap.ts` 启动 SQLite Worker（OPFS sahpool）→ `store-sqlite.ts`（主线程内存镜像 + 写后队列）；`store.ts` 为不支持 OPFS 时的明确回退；接口保持 `NoteStore` 不变。桌面端（`apps/desktop`）复用同一前端，`bootstrap.ts` 检测 Tauri 走 `store-desktop.ts`（`db_init/db_exec/db_search`，本地模式 origin=`local`，不发网络请求）。
- Rust/Tauri 构建产物统一在仓库根 `target/`（`.cargo/config.toml`），不要放进 `apps/*/target` 或 `packages/*/target`（会被守卫当源码扫描）。
- 测试用中文行为句命名（测试名即规格）；Worker 测试用 `apps/worker/src/test/node-d1.ts`（node:sqlite 适配 D1）。
- `.wrangler/`、`dist/`、`node_modules/` 是生成物，不读不提交。