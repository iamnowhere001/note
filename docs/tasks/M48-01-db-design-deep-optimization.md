# M48-01 · 数据库设计深度优化（索引 / GC / 写入热路径）

何时读我：评审或修改 D1 / 本地 SQLite schema、维护 Cron、本地索引写入路径时。上游：`docs/adr/0031-database-index-and-gc-optimization.md`、v3.0 §6.1；依赖：ADR-0023 / 0026 / 0029。

## 目标

以真实 schema 的 `EXPLAIN QUERY PLAN` 与合成数据为依据，对服务端 D1 与本地 SQLite 做一轮可量化优化的数据库设计加固：删除冗余索引、按查询模式重建排序/GC 索引、消除维护中的 N 次全表扫描、清理过期会话、收紧本地写入索引热路径，并补齐迁移/契约/维护测试。

## 非目标

不改同步协议、API 响应语义（仅 `MaintenanceResult` 加法字段）、不新增运行时依赖、不改 UI 行为与既有测试断言；不引入 `note_attachments` 关联表或 revision 差分存储（留作后续 ADR）。

## 验收标准（可测）

- [x] 服务端迁移 0007：`idx_changes_entity` / `idx_changes_created` / `idx_notes_pinned` 已删除；最近卡片、孤儿附件、revision/mutation 清理、会话清理查询 `EXPLAIN QUERY PLAN` 命中新索引且无临时排序。
- [x] 维护任务孤儿附件引用核对为单次 `json_each` 扫描（不再逐候选 `LIKE` 扫 `notes`），并新增过期/撤销会话清理（`MaintenanceResult.step/remaining.sessions`）。
- [x] 本地迁移 v6（TS 与 Rust SQL 一致）：`idx_notes_timeline`、`idx_notes_dirty`、`idx_pending_mutations_note`（UNIQUE）生效，v5 数据升级保留。
- [x] 本地 `putNote` / Rust `put_note` 在正文未变时跳过 FTS 与标签重建（测试用执行器 spy 断言）。
- [x] Worker 迁移/维护测试、local-db TS/Rust 契约测试、`pnpm verify` 全绿；部署包 `deploy/` 重新生成。

## 涉及文件（预期）

`packages/db/src/{server,local}.ts`、`apps/worker/migrations/0007_db_index_optimization.sql`、`apps/worker/src/{maintenance,setup.test,api.test}.ts`、`packages/local-db/src/{local-db,local-db.test,migrations-parity.test}.ts`、`packages/local-db/rust/src/{migrations,db}.rs`、`packages/local-db/rust/tests/contract.rs`、`docs/adr/0031-*.md`、v3.0 §6.1、ADR-0026、`docs/tasks/README.md`、`CHANGELOG.md`、`deploy/`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：D1 对表达式/部分索引的支持（SQLite 3.51 已验证）、旧库索引名冲突（迁移先 DROP 再 CREATE）、`json_each` 对坏 JSON 的容错（用 `json_valid` 包一层）。

## 实际改动与偏差

服务端迁移 0007：移除冗余/未命中索引（changes_entity/changes_created/notes_pinned），重建 notes 时间线(created_at,id) 与附件 GC 复合表达式索引，补齐 revision/mutation/session/pair/challenge 维护索引；维护任务孤儿引用改为单次 json_each 扫描并新增过期/撤销会话清理（MaintenanceResult 增加 sessions）。
本地迁移 v6（TS/Rust 同步）：idx_notes_timeline、匹配排序的 idx_notes_dirty、pending_mutations(note_id) 唯一索引；TS/Rust putNote 在正文未变时跳过 FTS 与标签重建。
验证：pnpm verify 全绿（新增 Worker 迁移/维护/会话与 local-db 迁移/写入 spy/Rust 契约测试），deploy/ 已重新生成。
