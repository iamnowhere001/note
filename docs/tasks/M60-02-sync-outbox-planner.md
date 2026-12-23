# M60-02 · 同步实现收敛（P1）：统一出站批次与裁决 handler 表

何时读我：改 `packages/sync/src/outbox.ts`、`packages/sync/src/engine.ts` 的选批/回执应用，或 `apps/worker/src/push-plan*.ts` 的批量裁决时。上游：ADR-0036（依赖 ADR-0035 / M60-01）。

## 目标

把客户端选批与回执应用里按 `mutation.type` 分叉的平行数组/分支，和 Worker `planBatch` 里内联的三段裁决，收敛为「同质出站项 / 单点分发 handler 表」；wire 形状与语义不变。

## 非目标

不改协议字段与版本（仍 v3）、不改裁决表（§6.4）、不改表结构、不改 UI；不动附件就绪逻辑（P2）。

## 验收标准（可测）

- [x] `packages/sync/src/outbox.ts`：`selectOutbox` 保持既有顺序（delete 待发 → dirty 卡片 → setting）与槽位规则（setting 占 1 槽）；`hasOutgoing` 复用同一组筛选；`OutboxItem.apply` 统一应用回执。
- [x] `SyncEngine`：`collectBatch` / `applyPushResults` 改用 `OutboxItem[]`，主循环不再出现 `m.type === 'setting.put'` 分支；`pushed` / `conflicts` / `retry` / `handled` 计数与重构前一致。
- [x] `apps/worker/src/push-plan-ops.ts`：`planSettingPut` / `planNotePut` / `planNoteDelete` 三个纯规划函数 + `PLANNERS` 分发；`planBatch` 只管幂等、记账与语句汇总；`duplicateResult` 单点构造幂等回执。
- [x] 测试：现有 `packages/sync` 与 Worker 测试全部不改语义通过；新增「delete 待发 + dirty 卡片 + setting 同批一次送达（顺序与回执）」用例（客户端与 Worker 各一）。
- [x] 文档：ADR-0036、`packages/sync/AGENTS.md`、`apps/worker/AGENTS.md` 更新；`pnpm verify` 全绿。

## 涉及文件（预期）

`packages/sync/src/{outbox.ts,engine.ts,index.ts}`、`packages/sync/src/engine.*.test.ts`、`apps/worker/src/{push-plan.ts,push-plan-ops.ts}`、`apps/worker/src/sync-roundtrip.test.ts`、`docs/adr/0036-sync-outbox-and-planner.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：选批的槽位计算与 setting 待发复用条件容易偏移，需以现有测试 + 混合批次新用例护航；Worker 拆分时保持语句追加顺序（CAS → notes → changes → 附件 → mutation_results）不变。

## 实际改动与偏差



（完成后补）
完成：新增 packages/sync/src/outbox.ts（OutboxItem / selectOutbox / hasOutgoing 单一筛选口径，顺序 delete 待发→dirty 卡片→setting，setting 占 1 槽），engine 去掉平行 pendings 数组与 setting.put 分支；Worker 拆出 push-plan-ops.ts（PLANNERS 处理器表：planNotePut/planNoteDelete/planSettingPut），planBatch 只做幂等与分发。
验证：packages/sync 37 例、worker 84 例通过；新增混合批次（delete+note.put+setting.put）客户端与 Worker 用例各一。
偏差：wire 形状不变；sync.test.ts「请求级非原子」的 invalid 样例由缺附件改为非法 noteId（缺附件在 M60-03 改回 missing）。
