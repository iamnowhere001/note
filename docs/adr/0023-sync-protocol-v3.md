# ADR-0023 · 同步协议 v3：快照首同步、changes 索引化与裁剪、整批原子裁决

状态：采纳（2026-12-22，M37-01 同步协议 v3）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

- 协议 v2 的 `changes` 是追加式全量日志，每条都带完整 `payload` 且永不裁剪；新设备（cursor=0）从 `seq=0` 重放全部历史版本，数据量随版本数线性膨胀。
- push 默认每批 3 条，每条 mutation 一个 `db.batch()`，一次往返只能推进 3 张卡片，且请求级非原子。
- `minCursor` 字段与客户端重置路径早已预留，但服务端恒返回 0，未真正启用。

## 决策

1. **协议版本 3（破坏性，直接升版本，不做 v2 双栈）**：`PROTOCOL_VERSION = 3`，`minProtocol = 3`；旧客户端收到 `426 Upgrade Required` 与升级提示。三端同仓发布。
2. **首次同步走快照**：新增 `GET /api/v1/sync/snapshot?after=<id>&limit=<n>`（上限 100），按 id keyset 分页返回 `notes` 当前行（含墓碑）、`setting`、`nextAfter`、`hasMore`、`snapshotCursor = MAX(seq)`。客户端在 `cursor === 0` 时先拉完快照并把游标设为 `snapshotCursor`，再进入增量 pull。
3. **changes 只存索引 + 真正启用 minCursor**：迁移 `0006_sync_v3_and_pairing.sql` 重建 `changes` 为 `(seq, entity_type, entity_id, op, rev, created_at)`，去 `payload` 列，保留 `UNIQUE(entity_type, entity_id, rev)` 与实体/创建时间索引。pull 页内按实体去重取最新 rev，再 JOIN `notes`/`settings` 当前快照返回；`after < minCursor` 时响应 `reset: true`，客户端清空本地后回到快照同步。
4. **批量裁决 + 整批原子**：`LIMITS.push` 默认 20、`MAX_PUSH_LIMIT = 50`（`DEFAULT_PUSH_LIMIT` 从 3 提到 20）。`push-plan.ts` 预取 ≤ 5 条读 SQL、Zod 校验失败的 mutation 先剔除为 `invalid`，纯函数逐条裁决并把所有写合并进 **1 个 `db.batch()`**。CAS 仍由 `note_revisions(note_id, rev)` 主键与 `changes` 唯一约束保证；约束冲突整批回滚 → 重读重裁最多 2 次，仍失败整批返回 `retry`。
5. **保留窗**：changes 由维护任务按「`created_at < 30 天` 且 `seq <= maxSeq - 2000`」裁剪（保留最近 2000 条与 30 天内变更）；`minCursor` 取剩余最小 seq。

## 备选与否决理由

- 保留 v2 双栈：需要长期维护两套 pull/push 语义且 free tier 下收益低，拒绝；同仓发版直接升级。
- 保留 `changes.payload` 并仅加裁剪：索引化后 pull 必须 JOIN 当前行才能拿到删除墓碑等语义；保留冗余 JSON 只增加 D1 写放大，拒绝。
- 逐条 batch + 仅靠 mutationId 幂等：请求级半提交会让客户端重试整批，增加无谓重放；整批原子减少往返与重试面。

## 兼容性与后果

- 迁移 0006 重建 `changes` 会丢弃旧日志行；旧客户端需要连同 Worker 升级到协议 3，升级前其首次同步将得到 426。已有 `notes`/`note_revisions` 数据保留，新客户端 cursor=0 通过快照恢复全量当前状态。
- 备份恢复脚本（`scripts/backup-restore.mjs`）与客户端逻辑备份不再写 `changes.payload`，旧备份仍可解析导入。
- 测试：`packages/sync` 的 push/pull 与快照/重置单测；worker `sync.test.ts`、`matrix.test.ts`、`engine.integration.test.ts` 覆盖批量原子、整批回滚 retry、快照与 minCursor；`pnpm --filter @note/worker exec vitest run` 与 `pnpm verify` 全绿。
