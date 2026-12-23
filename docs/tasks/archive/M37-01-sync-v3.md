# M37-01 · 同步协议 v3（快照、changes 索引化与裁剪、批量裁决）

何时读我：改 `packages/sync`、`apps/worker/src/{push,pull,snapshot,push-plan}.ts` 或 `changes` 表结构时。上游：`docs/design/sync-friendliness-plan.md` §4.4–4.6；ADR-0023。

## 目标
把同步协议升到 v3：新设备走当前状态快照，`changes` 只存索引并真正启用 `minCursor`/`reset`，push 默认批量 20（上限 50）且整批一个 `db.batch()` 原子提交，CAS 冲突整批回滚重读重裁。

## 非目标
不保留 v2 双栈（`426` 提示升级）；不改冲突裁决语义（§6.4）；不做实时通知。

## 验收标准（可测）
- [x] `PROTOCOL_VERSION=3`、`DEFAULT_PUSH_LIMIT=20`、`MAX_PUSH_LIMIT=50`；`SnapshotResponse` 与 `PullResponse.reset?` 类型；`SyncStore` 移除 `lastMaintenanceAt`
- [x] 迁移 0006 重建 `changes`（去 payload，保留 UNIQUE(entity_type,entity_id,rev) 与 idx_changes_entity / idx_changes_created）；`push-plan.ts` 预取 ≤5 读 SQL、invalid 剔除、单 batch 原子、约束冲突整批回滚重试 ≤2、其余整批 retry
- [x] `GET /api/v1/sync/snapshot`（id keyset，MAX_SNAPSHOT_PAGE=100，含墓碑与 setting，snapshotCursor=MAX(seq)）；pull 页内按实体去重 JOIN 当前行，`after<minCursor` 返回 `reset:true`
- [x] `SyncEngine`：cursor=0 先 `runSnapshot` 再增量 pull；遇 `reset` 清空本地并回快照；删除客户端维护循环与 `maintenance` 方法
- [x] 维护裁剪 changes（`created_at<30d 且 seq<=maxSeq-2000`，单步 500）；`minCursor` 取最小保留 seq
- [x] `packages/sync` 与 worker 同步测试（push/pull 限额、快照、reset、整批原子与回滚 retry）通过；备份恢复脚本/逻辑备份不再写 `changes.payload`
- [x] `docs/adr/0023-*.md`、spec §5.7/§6.1/§6.3/§6.5/§6.6 与 `spec-index.md` 行号更新

## 涉及文件（预期）
`packages/core/src/schemas.ts`、`packages/sync/src/{store,limits,engine,test-fixtures,engine.push.test,engine.pull.test}.ts`、`packages/db/src/server.ts`、`apps/worker/migrations/0006_*.sql`、`apps/worker/src/{types,push,push-plan,pull,snapshot,maintenance,tokens,notes,app}.ts`、`scripts/backup-restore.mjs`、`apps/web/src/domain/transfer/backup.ts`。

## 估时 / 风险
≤ 1–2 个 Agent 工作轮；风险：迁移 0006 重建表丢弃旧 changes 行，升级后旧游标客户端必须走快照；node:sqlite 需验证 DROP+RENAME 保留 AUTOINCREMENT（已测）。

## 实际改动与偏差

完成：协议 v3：PROTOCOL_VERSION=3、push 默认 20 上限 50、SnapshotResponse/PullResponse.reset、移除 lastMaintenanceAt 与客户端维护循环；迁移 0006 重建 changes（去 payload、索引化）、新增 pair_tokens；snapshot 接口 keyset 分页；pull 页内去重 JOIN 当前行并返回 reset；push-plan 预览+单 db.batch 整批原子、约束冲突整批回滚重裁 ≤2；changes 裁剪 30 天且保留 2000 条。偏差：v2 不兼容（426）；备份生成/恢复脚本不再写 changes.payload；backup-restore 测试与 flomo 桩已更新。验证：sync/worker 全部测试通过；pnpm verify 全绿。
