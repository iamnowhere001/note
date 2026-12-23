# M0-01 · 仓库骨架与共享契约

何时读我：实现/评审此卡时。上游：v3.0 §5.3–§5.4、§6.1；依赖：无。

## 目标
建立 pnpm + Turborepo monorepo 骨架：`packages/core`（纯函数与协议 schema）、`packages/db`（服务端 D1 迁移与本地 SQLite schema）、`packages/sync`、`apps/worker`、`apps/web` 的目录、tsconfig 与脚本；锁定依赖版本。

## 非目标
不实现任何界面样式细节；不实现同步协议（M0-02）；不引入 Rust/Tauri 构建；不配置 CI 托管 runner。

## 验收标准（可测）
- [x] `pnpm install` 成功，lockfile 通过供应链策略校验；依赖精确锁定版本。
- [x] `packages/core`：标签解析、文本归一化、时间、UUIDv7、合并、回顾选卡、搜索索引/查询全部为纯函数并通过单测（含 300 组随机对拍）。
- [x] `packages/db`：`SERVER_MIGRATIONS` v1 与 `apps/worker/migrations/0001_init.sql` 一致；服务端无 FTS/tags/note_tags/user_id；本地 schema 是超集。
- [x] `pnpm --filter @note/core typecheck && pnpm --filter @note/core test` 全绿。
- [x] 单文件 ≤ 400 行；`packages/core` 无任何运行时依赖（zod 除外，worker 使用）。

## 涉及文件（预期）
`package.json`、`pnpm-workspace.yaml`、`turbo.json`、`tsconfig.base.json`、`packages/core/src/*`、`packages/db/src/{server,local,index}.ts`、`apps/worker/migrations/0001_init.sql`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：TypeScript 7 严格选项（`noUncheckedIndexedAccess`、`verbatimModuleSyntax`）导致类型摩擦。

## 实际改动与偏差
- 2026-12-19：完成骨架与 core/db；pnpm 12 用 `allowBuilds` 替代 `onlyBuiltDependencies`（`esbuild`/`workerd` 放行）。
- `apps/worker/migrations/0001_init.sql` 由 `packages/db/src/server.ts` 的 `m0001` 提取生成，修改 schema 时两处需同步。
- `@note/db` 暂无独立测试（`vitest run --passWithNoTests`），迁移已由 Worker 测试覆盖；契约测试在 M0-06/M1 落地。
