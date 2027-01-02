# ADR-0036 · 同步实现收敛（P1）：统一出站批次与裁决 handler 表

状态：采纳（2026-12-23，M60-02）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

P0（ADR-0035）把网络往返收敛成单循环后，同步链路上还剩两类「按实体分叉」的重复结构：

- 客户端 `SyncEngine` 选批时把 delete 待发、dirty 卡片、设置拼成两个平行数组（`mutations` 与带 `null` 占位的 `pendings`），回执应用循环里再按 `m.type === 'setting.put'` 分支到不同函数；`hasOutgoing` 与选批各自重复一遍筛选条件。
- Worker `push-plan.ts` 的 `planBatch` 在一个 200 行循环里内联了 `setting.put` / `note.delete` / `note.put` 三段裁决，幂等 `duplicate` 的构造写了两遍，流程分支和局部状态（`settingState` / `noteStates`）交织。

## 决策

1. **客户端新增 `packages/sync/src/outbox.ts`**：`OutboxItem = { mutation, apply(ctx, r) }`。`selectOutbox` 按既有优先级（delete 待发 → dirty 卡片 → setting）和既有槽位规则（有 setting 待发时为它留 1 个槽）生成同质列表；每个条目用闭包捕获对应 pending / setting，回执经 `applyNoteResult`（内部再分 delete）或 `applySettingResult` 应用。`hasOutgoing` 与选批复用同一组筛选函数。`SyncEngine.applyPushResults` 变成一个循环：按 `mutationId` 取回执 → `item.apply` → 按结果计数，不再按 mutation 类型分支，也不再维护平行数组。
2. **Worker 新增 `apps/worker/src/push-plan-ops.ts`**：三个纯规划函数 `planSettingPut` / `planNotePut` / `planNoteDelete`，签名统一为 `(m, ctx) => PushResultOut`；`planBatch` 通过 `PLANNERS: Record<MutationInput['type'], Planner>` 单点分发，主循环只负责幂等判定、记账与汇总语句。幂等 `duplicate` 结果统一由 `duplicateResult(m, ctx)` 生成。
3. **wire 形状不变**：`note.put` / `note.delete` / `setting.put` 三态判别联合、`changes`、表结构与裁决语义全部不动；协议仍为 v3。

## 备选与否决理由

- **把 wire 改成 `{ entity, op, entityId }` 统一信封**：要么破坏 v3 兼容（旧 Worker 返回 400），要么升 v4 强制全部端侧与自部署实例同时升级；且三种语义（写入 / 物理清理 / 设置无合并）仍然各需要一个处理器，分支总数不变。否决。
- **把 setting 塞进笔记记录流**：设置是单例行、无三方合并语义，混入 `notes` 会污染卡片查询与备份，代价大于收益。否决。

## 兼容性与后果

- 纯结构重构，行为不变：`packages/sync` 现有 34 例与 Worker 全部测试作为回归护栏；新增「delete + note + setting 同批出站一次送达」用例。
- 对外可见变化仅限代码组织：`packages/sync/src/outbox.ts`、`apps/worker/src/push-plan-ops.ts` 为新模块；不改数据库、协议、UI。