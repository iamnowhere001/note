# ADR-0006 · 并发控制用 `note_revisions` 主键显式 CAS + 客户端 `server_rev / dirty / local_edit_seq` 状态机

状态：采纳（2026-12-19）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
多设备离线编辑后同步需要可预测的收敛与冲突语义。D1 没有交互式事务（只有 batch 原子批），依赖 `IF-MATCH` 式的隐式版本或最后写入者获胜都会静默丢数据；客户端也需要一个能在本地 SQLite 上直接映射、可单测的状态机。

## 决策
- 服务端：`note_revisions(note_id, rev)` 主键作为显式 CAS 依据。每个 `note.put` 携带 `baseRev`；在同一个 D1 `batch` 中校验/写入 revision、notes、changes、mutation_results。`baseRev` 等于当前 rev 才接受（`op` upsert/delete + 内容三方合并）；否则进入裁决（`adjudicate.ts`）：可合并字段合并，正文两侧都改且不同 → `conflict`，返回原卡片（`remote.rev + 1`，远端内容）与冲突副本（rev 1，`conflictOf` = 原 id，`state = normal`）。
- 幂等：`mutation_results(mutation_id)` 去重，重复请求返回 `duplicate` 且不重复写 `changes`。
- 清理后的迟到写：物理删除不存在时返回 `gone` + 冲突副本，客户端删除本地原卡片并保留副本。
- `setting.put` 无合并语义：rev 不一致返回服务端当前值（`conflict`，客户端以服务端为准）。
- 客户端状态机（`packages/sync`）：每张卡片维护 `serverRev`（最近服务端确认版本）、`dirty`、`localEditSeq`（单调递增）；`pending` 记录 `{mutationId, baseRev, editSeq}`。
  - 重试永远复用同一 `mutationId`。
  - push 期间若 `localEditSeq > pending.editSeq`，回执只前进 `serverRev`，保留本地字段并保持 `dirty`，下一轮用新 `baseRev` 再推。
  - pull 不覆盖 `dirty` 卡片、不推进其 `serverRev`。
  - `invalid` 移出队列并屏蔽直到再次编辑；`conflict` 的本地更新编辑转移到冲突副本。
- 批量与退避：默认 push ≤3 / pull ≤50，受响应 `limits` 约束；失败减半并退避，连续成功缓慢恢复。

## 备选与否决理由
- 服务端 last-write-wins：实现简单但静默丢编辑，违反 E2。
- CRDT（Yjs/Automerge）：对卡片正文这种整体替换场景过重，且需要额外服务端存储与依赖；字段级合并已足够。
- Durable Object 串行化：额外绑定，免费层不确定，违背 ADR-0001。

## 后果
- 同步语义的权威规格是 `packages/sync/src/engine.push.test.ts`、`engine.pull.test.ts` 与 `apps/worker/src/sync.test.ts`、`engine.integration.test.ts` 的中文用例名；改语义 = 先改测试 + 新 ADR。
- `changes` 的 `rev` 字段与 `notes.rev` 一致，客户端据此忽略比本地旧的 revision。
- 服务端每次 push 的查询数受单 mutation batch 限制；新增查询必须通过 `verify:budget`/CPU 实测（M0-05）。
