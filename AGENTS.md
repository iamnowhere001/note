# note · Agent 指南

一句话：本地优先、单账号、BYOC Cloudflare 免费层的卡片笔记（开源，单人 + Agent 迭代）。
先读 `docs/README.md` 找当前任务卡；不要整读 lockfile、`dist/`、`node_modules/`。

## 开工前（3 步）

1. 读本文件 → 当前任务卡 `docs/tasks/<ID>-<slug>.md` → 对应包/应用的 `AGENTS.md`。
2. 把任务卡的验收清单复制进你的计划；一次只做一张卡，不顺手改无关模块。
3. 先写/改失败测试（红）→ 最小实现（绿）→ `pnpm verify` → 更新任务卡尾注与 `CHANGELOG.md`。

## 命令（提交前必须全绿）

| 命令 | 作用 |
|---|---|
| `pnpm check` | Turbo：全部包 typecheck + 单测（反馈 ≤ 15s） |
| `pnpm test:sync` | 客户端同步引擎状态机 + Worker 集成同步用例 |
| `pnpm test:worker` | Worker：D1 迁移、CAS、幂等、协议、CORS |
| `pnpm test:contract` | LocalDb 契约骨架（M0 占位，M1 双实现接入） |
| `pnpm test:e2e` | Playwright 关键路径（M1 起落地，目前为明确标注的占位） |
| `pnpm verify:ux` | 色板对比度 + 文案快照（E3/E4/E9） |
| `pnpm verify:budget` | 首屏 JS/CSS gzip 预算（需先 `pnpm build`） |
| `pnpm verify` | 守卫 + 全部测试 + 构建 + UX + 预算；**唯一完成标准** |
| `pnpm dev:web` / `pnpm dev:worker` | 本地开发（Vite 代理 `/api` → `127.0.0.1:8787`） |

## 目录导航

| 路径 | 职责 | 规格 |
|---|---|---|
| `packages/core` | 协议类型、Zod schema、标签解析、搜索索引/查询、时间、合并、回顾选卡（纯函数） | v3.0 §3、§5.7、§6 |
| `packages/db` | 服务端 D1 迁移 SQL + 本地 SQLite schema（无 ORM） | v3.0 §6.1 |
| `packages/local-db` | sqlite-wasm `LocalDb implements NoteStore`、迁移、标签/FTS、契约测试 | v3.0 §4.4、§5.5–5.6 |
| `packages/sync` | `NoteStore` 端口、`SyncEngine`（push/pull/退避/冲突应用）、`apply.ts` | v3.0 §6.3–6.8 |
| `apps/worker` | Hono Worker：`/api/v1/*`、D1/R2、鉴权、维护、备份；`src/test/` 用 node:sqlite 模拟 D1 | v3.0 §5.7 |
| `apps/web` | React 19 + Vite + Tailwind 4 客户端；M0 本地库为 localStorage 适配器 | v3.0 §3、§4 |
| `docs/` | 索引、ADR、体验不变量、任务卡、度量日志 | `docs/README.md` |
| `scripts/verify` | 红线守卫与预算脚本（改动需人工批准） | 本文件红线 |

## 红线（违反即打回，`pnpm verify:guards` 会拦截一部分）

- **单文件 ≤ 400 行**；超了就拆模块，不加注释硬撑。函数保持短小、纯逻辑可单测。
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

- 新增运行时依赖；产品范围变化；协议/数据模型/状态机语义变更；
- 需要删除或放宽测试、改 `scripts/verify/*` 阈值；
- 发现文档与代码冲突，或任务卡「非目标」需要扩大范围。

发现范围要扩大时：在任务卡里追加「## 发现」并停下，不要自行扩权。

## 环境与工具

- Node ≥ 24（当前 26.x），pnpm 12.30.1；Rust stable 1.100.1（`~/.cargo/bin`）+ `@tauri-apps/cli` 2.13.0（已安装；无 cargo 的机器上 `test:rust` 会明确跳过，不要假装通过）。本机 `~/.cargo/config.toml` 配置了 USTC crates 稀疏镜像。
- Web 端本地库：`apps/web/src/bootstrap.ts` 启动 SQLite Worker（OPFS sahpool）→ `store-sqlite.ts`（主线程内存镜像 + 写后队列）；`store.ts` 为不支持 OPFS 时的明确回退；接口保持 `NoteStore` 不变。桌面端（`apps/desktop`）复用同一前端，`bootstrap.ts` 检测 Tauri 走 `store-desktop.ts`（`db_init/db_exec/db_search`，本地模式 origin=`local`，不发网络请求）。
- Rust/Tauri 构建产物统一在仓库根 `target/`（`.cargo/config.toml`），不要放进 `apps/*/target` 或 `packages/*/target`（会被守卫当源码扫描）。
- 测试用中文行为句命名（测试名即规格）；Worker 测试用 `apps/worker/src/test/node-d1.ts`（node:sqlite 适配 D1）。
- `.wrangler/`、`dist/`、`node_modules/` 是生成物，不读不提交。
