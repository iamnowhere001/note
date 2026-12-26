# M101-02 · 同步裁决共享基座归位（push-plan 共享类型 / 写语句辅助 + notes/docs 同场景矩阵）

档位：M
何时读我：增改 `apps/worker/src/push-plan*.ts` 的裁决器、共享类型或回执 / changes 写语句辅助时。上游：`apps/worker/AGENTS.md`、ADR-0036、ADR-0050。

## 目标
1. 共享类型与上下文从 `push-plan-ops.ts` 抽到独立模块 `push-plan-base.ts`：`PushResultOut` / `Prefetched` / `PlanContext` / `PlanCtx` / `PlanOutcome` 与 `settingValue` / `snapshotOrNull` / `kbSnapshotOrNull` / `docSnapshotOrNull` / `duplicateResult`；`push-plan-docs.ts` 与 `push-plan-ops.ts` 成为对等 planner，互不 import。
2. `mutation_results` 回执（`recordResult`）与 `changes` 追加（`writeChange`）收敛为共享辅助：docs 删除本地副本，ops 内散落的内联 `INSERT INTO mutation_results` / `INSERT INTO changes` 统一改调用，SQL 语义与 `response_json` 键顺序不变。
3. `PLANNERS` 表与 `planMutation` 分发随入口归位到 `push-plan.ts`（组合根同时引入 notes 侧与 docs 侧 planner）；`push-plan.ts` 继续对外再导出 `PlanContext` / `PlanOutcome` / `Prefetched` / `PushResultOut`，`push.ts` 不需改 import。
4. 新增表驱动测试 `push-plan-parity.test.ts`：同一组场景矩阵分别驱动 note / doc 两侧，锁定共享契约不变量（回执落库、changes 追加、冲突副本、missing 不写回执、删除不存在实体、同批重复与重试幂等），并断言两个 planner 模块互不横向 import。
5. 文档：`apps/worker/AGENTS.md` 文件地图补 `push-plan-base.ts` 与三文件分工；`docs/architecture/overview.md` Worker 模块清单同步。

## 非目标
不改协议 schema、迁移、幂等 / CAS / 冲突语义与任何响应字段；不抽「notes / docs 通用 planner 泛型框架」；不动 `packages/sync` 侧；不改 notes 侧 diff3 合并与文档软删胜出逻辑。

## 验收标准（可测）
- [x] 红：`push-plan-parity.test.ts` 的「planner 模块互不 import」断言在改前失败（`push-plan-docs.ts` 引 `push-plan-ops.ts`）
- [x] 绿：`planMutation` / `PLANNERS` 位于 `push-plan.ts`，`push-plan-ops.ts` 与 `push-plan-docs.ts` 均只依赖 `push-plan-base.ts`
- [x] 共享场景矩阵 7 个场景在 note / doc 两侧通过；`pnpm --filter @note/worker test` 全过（含既有 sync / docs-sync / matrix）
- [x] `pnpm verify` → `VERIFY_OK`；涉及文件均 ≤ 600 行

## 验收证据
- 红：改前运行 `pnpm --filter @note/worker exec vitest run src/push-plan-parity.test.ts` → 14 passed（矩阵基线）/ 2 failed（边界：docs 引 ops、base 文件不存在）
- 绿：改后同命令 → 16 passed；`pnpm --filter @note/worker test` → 15 文件 / 119 passed；`pnpm test:sync` → 8 passed
- 行数：push-plan-base.ts 115 / push-plan-ops.ts 337 / push-plan-docs.ts 352 / push-plan.ts 106 / push-plan-parity.test.ts 226（均 ≤ 600）
- 质量门：`pnpm check` 0 warnings / 0 errors；`pnpm verify` → `VERIFY_OK（共 6.3s）`

## 涉及文件（预期）
新增 `apps/worker/src/push-plan-base.ts`、`apps/worker/src/push-plan-parity.test.ts`；改 `apps/worker/src/{push-plan.ts,push-plan-ops.ts,push-plan-docs.ts}`、`apps/worker/AGENTS.md`、`docs/architecture/overview.md`、`docs/tasks/README.md`

## 规模 / 风险
约 9 文件 / 约 450 行。风险：低——纯重构不改行为。易错点：`planSettingPut` 冲突路径原用 `INSERT OR REPLACE INTO mutation_results`，收敛为 `recordResult`（普通 INSERT）依赖 planBatch 已按 processed / mutationResults 判重；`response_json` 的 JSON 键顺序保持与改造前一致。

## 实际改动与偏差

共享类型 / 批内上下文 / recordResult / writeChange 抽入 push-plan-base.ts；PLANNERS 与 planMutation 归位 push-plan.ts，notes / docs 两侧 planner 互不 import，内联回执与 changes SQL 全部收敛调用共享辅助；新增 push-plan-parity.test.ts 以 7 个场景 × note / doc 两侧锁定契约不变量并断言模块边界。规模 9 文件 / 约 627 行（含测试 226 行，略超预期 450）。
