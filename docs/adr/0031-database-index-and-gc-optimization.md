# ADR-0031 · 数据库设计深度优化：按查询计划重建索引、GC 查询与写入热路径

状态：采纳（2026-12-22，M48-01）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

一次基于真实 schema + 合成数据（2 万卡片、10 万 revision、10 万 mutation_results、5 千附件、5 千 changes）的 `EXPLAIN QUERY PLAN` 审计发现：

- 服务端 `idx_changes_entity` 与 `UNIQUE(entity_type, entity_id, rev)` 自动索引同列，`idx_changes_created`、`idx_notes_pinned` 没有任何查询命中，却在每次写入时付出维护成本。
- `handleRecentNotes` 的 `ORDER BY created_at DESC, id DESC` 在 `idx_notes_created(created_at DESC)` 上仍需临时 B-tree 排序；`idx_attachments_gc(detached_at, created_at)` 因维护查询使用 `COALESCE(detached_at, created_at)` 完全无法命中，孤儿清理退化为 `idx_attachments_note` + 全量排序。
- `note_revisions` 90 天裁剪、`mutation_results` 90 天清理、配对链接与挑战过期清理均无可用索引（全表扫描）；`sessions` 没有 `device_id` / `expires_at` / `revoked_at` 索引，且维护任务从不清理过期或已撤销会话。
- 孤儿附件二次确认按候选逐条执行 `notes.attachments_json LIKE '%"id"%'`：一次维护最多 40 次 `notes` 全表扫描。
- 本地 `listNotes()`（`ORDER BY created_at DESC, id ASC`）全表扫描 + 临时排序；`listDirtyNotes()` 索引列与排序不匹配；`pending_mutations` 按 `note_id` 查询/删除没有索引；`putNote` 即使只改置顶/回收站/同步元数据也重建 FTS5 分词行与全部标签。

## 决策

1. **服务端迁移 0007**（`packages/db/src/server.ts` + `apps/worker/migrations/0007_db_index_optimization.sql`）：
   - 删除冗余/未命中索引：`idx_changes_entity`、`idx_changes_created`、`idx_notes_pinned`。
   - 重建 `idx_notes_created ON notes(created_at DESC, id DESC) WHERE deleted_at IS NULL`（消除最近卡片排序临时 B-tree）。
   - 重建 `idx_attachments_gc ON attachments(note_id, COALESCE(detached_at, created_at))`（等值 `note_id IS NULL` + 有序范围扫描，同时覆盖筛选与排序）。
   - 新增维护索引：`note_revisions(updated_at)`、`mutation_results(created_at)`、`sessions(device_id)`、`sessions(expires_at)`、`sessions(revoked_at) WHERE revoked_at IS NOT NULL`、`pair_tokens(created_by_device_id, created_at DESC)`、`webauthn_challenges(expires_at)`。
2. **维护任务（`apps/worker/src/maintenance.ts`）**：
   - 孤儿附件引用核对改为一次 `json_each` 扫描（`json_valid` 防御非法 JSON），不再按候选逐条 `LIKE` 扫 `notes`。
   - 新增会话清理：`expires_at <= now` 单步最多 50 条、`revoked_at` 超过 7 天单步最多 50 条；`MaintenanceResult.step/remaining` 增加 `sessions`（加法字段）。
   - 配对链接/会话删除排序走新索引，避免全表扫描。
3. **本地迁移 v6**（`packages/db/src/local.ts` + `packages/local-db/rust/src/migrations.rs` 同步）：
   - 用 `idx_notes_timeline ON notes(created_at DESC, id ASC)` 取代 `idx_notes_created`，覆盖 `listNotes()` 与搜索 `activeNotes` 的排序。
   - `idx_notes_dirty ON notes(local_edit_seq, updated_at) WHERE dirty = 1`，匹配待推送队列排序。
   - `UNIQUE INDEX idx_pending_mutations_note ON pending_mutations(note_id)`：把「每张卡片至多一条待发」从约定变成数据库约束，并让 `getPending/putPending/deletePending` 走索引。
4. **本地写入热路径**：TS `LocalDb.putNote` 与 Rust `put_note_inner` 先读旧正文，仅当卡片新建或正文变化时才重建 `notes_fts` 与标签索引；置顶/回收站/附件/同步元数据更新只做一次主表 upsert。
5. **不改协议与同步语义**：无新表、无列语义变化；服务端 0007 只重建索引，老客户端 / 老部署升级后自动迁移；本地 v6 只重建索引与加唯一约束（写入路径本来就先删后插，不会产生重复）。

## 备选与否决理由

- 服务端增加 `note_attachments` 关联表替代 `attachments_json`：能彻底消除 JSON 扫描并支持外键引用，但涉及 push/pull/备份/维护的数据模型变更与回填，留作后续候选（需要单独 ADR）。
- 把 `note_revisions` 改为差分/压缩存储：收益需以真实 D1 用量验证，且现有 90 天 TTL + 索引已覆盖清理成本；先不做。
- 本地 FTS5 改为 contentless 表：需改写删除协议（需传入原文本）且收益仅是存储，暂不做。

## 兼容性与后果

- 迁移 0007 在空库与已有库均可一次执行（先 DROP 旧索引再 CREATE，同事务 atomic batch）；Worker 自迁移与 `wrangler d1 migrations apply` 共用迁移记录。
- 本地 v6 在 rusqlite / sqlite-wasm 上等价；`d1` 与本地均依赖 SQLite ≥ 3.9 的表达式/部分索引（D1 与 SQLite 3.51 满足）。
- `MaintenanceResult` 只增字段，旧调用方忽略未知字段不受影响。
- 部署包 `deploy/migrations/` 需随 `pnpm selfhost:bundle` 重新生成。