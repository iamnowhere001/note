# M66-01 · 知识库文档地基：服务端 0008 迁移、本地 v7 与共享 schema/限额

何时读我：实现/评审知识库文档数据层地基时。上游：`docs/design/knowledge-base-docs.md` §5.1–§5.3、§6.1；依赖：M65-02（ADR-0050）。

## 目标

落库服务端 `0008_docs.sql`（`knowledge_bases` / `docs` / `attachments.doc_id`）与本地迁移 v7（TS 与 Rust 同一份 SQL，含 `docs_fts`、`doc_history`、`pending_mutations.entity_type`），并在 `packages/core` 提供知识库/文档的共享 Zod schema、限额常量与 32 个图标白名单；先写失败测试再实现。

## 非目标

不改 Worker push/pull/snapshot 与同步引擎（M66-02）；不改 Web 数据层与界面（M66-03 起）；不实现 docs 搜索文本构建与 Rust kb/docs CRUD（M69-01/后续卡）；不在本卡刷新 `deploy/migrations/`（生成物只在 release 提交变更）。

## 验收标准（可测）

- [x] 服务端 0008：空库 → 最新与 0007 → 0008 升级路径均建出 `knowledge_bases`/`docs` 表、索引与 `attachments.doc_id`，旧数据保留；`SERVER_MIGRATIONS` 与 `apps/worker/migrations/0008_docs.sql` 逐条一致（Worker 迁移测试）。
- [x] 本地 v7：TS `LOCAL_MIGRATIONS[6]` 与 Rust `LOCAL_V7` 逐字对齐（`migrations-parity.test.ts`），v6 → v7 升级保留旧卡片与 pending（`entity_type` 默认 `'note'`），建出 `docs_fts`、`doc_history`、`docs`/`knowledge_bases` 全部列与索引（TS + Rust 契约测试）。
- [x] 共享 schema/限额：`kb.put`/`doc.put`/`doc.delete`/`kb.delete` 与 payload 校验覆盖边界（知识库名 120、描述 500、标题 200、正文 100 000 UTF-16 码元、attachmentIds 30、树深 8、图标 32 个白名单），`packages/core/src/docs.test.ts` 全绿。
- [x] `pnpm test:contract`、迁移 parity、schema/限额单测全绿，`pnpm verify` 全绿。

## 涉及文件（预期）

`packages/db/src/server.ts`、`apps/worker/migrations/0008_docs.sql`、`apps/worker/src/{migrations.test.ts,setup.test.ts}`、`packages/db/src/local.ts`、`packages/local-db/{src/migrations-parity.test.ts,src/local-db.test.ts,rust/src/migrations.rs,rust/tests/contract.rs}`、`packages/core/src/{docs.ts,docs.test.ts,index.ts}`、本卡与索引。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：FTS5 / CHECK 在 sqlite-wasm、node:sqlite 与 rusqlite 三端行为差异；迁移 SQL 必须 TS/Rust 逐字一致。

## 实际改动与偏差

服务端新增 0008_docs.sql（knowledge_bases/docs、索引与 attachments.doc_id）并登记 SERVER_MIGRATIONS/迁移文件；本地迁移 v7 在 TS 与 Rust 三处同一份 SQL（docs_fts、doc_history、pending_mutations.entity_type、attachments.doc_id），v6→v7 升级保留旧数据。
core 新增 docs.ts：DOC_LIMITS、32 个图标白名单与 kb.put/doc.put/doc.delete/kb.delete 的 Zod schema（长度按 UTF-16 码元校验）；mutationSchema 暂未并入文档 mutation，待 M66-02 接入 Worker push。
deploy/migrations 未刷新（commit-msg 守卫禁止 feat 改 deploy/，留待发版 bundle）；docs 搜索文本构建与 Rust kb/docs CRUD 留 M69-01/后续卡。
