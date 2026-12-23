# M49-01 · 工程配置与依赖治理深度优化（package.json / pnpm catalog / Turbo / CI）

何时读我：评审或调整工作区依赖版本、包清单、Turbo 缓存输入、CI 缓存时。上游：`docs/architecture/overview.md` §8、根 `AGENTS.md` 红线；依赖：无。

## 目标

把 monorepo 的依赖与构建配置从「能跑」提升为「单一来源、包自包含、缓存可信」：共用第三方依赖版本收敛到 pnpm catalog，消除子包对根提升的隐式依赖，修正 Turbo 构建缓存漏算的输入，补齐 CI 的 Turbo 缓存，并清理入库的 TypeScript 增量缓存文件。

## 非目标

不新增任何运行时/开发依赖（只重新声明已在 lockfile 中的 `typescript` / `vitest` / `@types/node`）；不改任何业务代码、协议、schema、测试断言与守卫阈值；不改根脚本名称与发版流程；不做目录搬迁。

## 验收标准（可测）

- [x] `pnpm-workspace.yaml` 增加 `catalog`（`@types/node` 26.6.12、`typescript` 7.1.2、`vitest` 5.1.2、`zod` 4.6.7 精确版本），core / web / worker / local-db 内对应依赖改为 `catalog:`。
- [x] 六个含 `typecheck`/`test` 的子包各自显式声明 `typescript`、`vitest`、`@types/node`（`devDependencies`，`catalog:`）；根 `devDependencies` 只留根级工具，不再提供子包可继承的 `tsc` / `vitest` bin。
- [x] 纯库包（core / db / sync / local-db）声明 `"sideEffects": false`；根 `engines` 补 `pnpm >= 12`。
- [x] `turbo.json`：`globalDependencies` 覆盖 `tsconfig.base.json` / `pnpm-workspace.yaml`；`build.inputs` 覆盖根 `package.json`、`CHANGELOG.md`、`packages/*/src/**`；改 `packages/core/src` 任一文件后 `@note/web#build` 哈希变化（dry-run 验证）。
- [x] CI 增加 `.turbo` 缓存（键含 lockfile / turbo / tsconfig / workspace 配置）并设 `TURBO_TELEMETRY_DISABLED=1`。
- [x] 删除入库的 `apps/web/tsconfig.tsbuildinfo` 并把 `*.tsbuildinfo` 加入 `.gitignore`；`pnpm install --frozen-lockfile` 通过。
- [x] `pnpm verify` 全绿（首屏预算不回归）。

## 涉及文件（预期）

`pnpm-workspace.yaml`、`package.json`、`packages/{core,db,sync,local-db}/package.json`、`apps/{web,worker}/package.json`、`turbo.json`、`.github/workflows/ci.yml`、`.gitignore`、`apps/web/tsconfig.tsbuildinfo`（删除）、`AGENTS.md`、`docs/architecture/overview.md` §8、`docs/tasks/README.md`、`CHANGELOG.md`、`pnpm-lock.yaml`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：`package.json` 增加显式 devDependencies 后 pnpm 隔离布局会让漏声明的 bin 直接报错（已逐包核对脚本）；Turbo 新增 `build.inputs` 可能让首次构建缓存失效（属预期）；`catalog:` 需 pnpm ≥ 10（项目锁定 12.30.1）。

## 实际改动与偏差

依赖版本收敛到 pnpm catalog（@types/node 26.6.12 / typescript 7.1.2 / vitest 5.1.2 / zod 4.6.7）；core/db/sync/local-db/web/worker 显式声明 typescript/vitest/@types/node，根只留根级工具（不再提供可继承 bin），纯库包补 sideEffects:false、根 engines 补 pnpm>=12。
Turbo：globalDependencies 覆盖 tsconfig.base.json/pnpm-workspace.yaml，build.inputs 补 CHANGELOG.md 与 packages/*/src（dry-run 验证哈希会随上游源码/CHANGELOG 变化）；CI 缓存 .turbo 并关闭遥测。
删除入库的 apps/web/tsconfig.tsbuildinfo 并忽略 *.tsbuildinfo；验证：pnpm install --frozen-lockfile 离线通过、pnpm check 冷跑 12/12、pnpm verify 全绿（首屏预算不回归）。
