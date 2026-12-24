# M72-01 · 文档域数据库优化（索引 / 清理 / 本地历史热路径）

何时读我：实现或评审知识库/文档 schema、维护清理、账号删除与本地文档历史时。上游：`docs/adr/0054-docs-db-index-and-cleanup-optimization.md`、ADR-0050；依赖：M48-01、M66-01、M66-02。

## 目标

以真实查询计划为依据，对知识库文档域做一轮数据库加固：服务端/本地按查询重建索引并移除未命中索引，补齐账号注销清理与空间用量估算，优化本地文档历史写入（避免每次保存读取全部历史正文）。

## 非目标

不改同步协议/API 字段语义，不引入附件引用新表，不改 UI 交互；不修改历史迁移；不新增依赖。

## 验收标准（可测）

- [x] 服务端迁移 0009：新增 `idx_kb_trash` / `idx_docs_kb`、重建 `idx_attachments_gc` 纳入 `doc_id`，移除未命中 `idx_kb_list` / `idx_docs_tree` / `idx_docs_updated` / `idx_attachments_doc`；知识库回收站/文档按库/孤儿附件候选查询计划命中新索引且无临时排序。
- [x] 维护任务清理到期知识库及其文档正常；`deleteAllCloudData` 同时清空 `knowledge_bases` / `docs`（注销后残留为 0）。
- [x] `/api/v1/usage` 的 `approxDbBytes` 计入知识库与文档内容（写文档后增量 ≥ 正文长度）。
- [x] 本地迁移 v9（TS/Rust SQL 一致）：`idx_kb_list` / `idx_docs_tree` 非部分索引匹配列表排序，新增 `idx_kb_dirty` / `idx_docs_dirty`，移除未命中索引；列表与脏队列查询计划无临时排序。
- [x] `doc_history` 新增 `bytes` 列并回填；60s 合并 / 30 条稀疏化 / 2MB 上限行为不变，普通保存不读取该文档全部历史行。
- [x] `pnpm verify` 全绿；`pnpm selfhost:bundle` 校验部署包可生成（`deploy/` 由发版提交刷新）。

## 涉及文件（预期）

`packages/db/src/{server,local}.ts`、`apps/worker/migrations/0009_docs_index_optimization.sql`、`apps/worker/src/{auth,usage,maintenance}.ts`、`apps/worker/src/{migrations,api,platform,docs-maintenance}.test.ts`、`packages/local-db/src/{doc-history-repo,local-db.test,docs-local.test}.ts`、`packages/local-db/rust/src/migrations.rs`、`packages/local-db/rust/tests/contract.rs`、`deploy/`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：本地 v9 新增 `bytes` 列需回填且 TS/Rust parity；历史裁剪边界需保持既有测试语义；服务端旧库升级索引名幂等由迁移版本保证。

## 实际改动与偏差



服务端 0009/本地 v9 按查询计划重建文档域索引并删除未命中索引；修复账号注销遗漏 `knowledge_bases`/`docs` 并把文档域计入 `approxDbBytes`；`doc_history` 增 `bytes` 列改增量裁剪，普通保存不再读全量历史。偏差：`idx_attachments_gc` 采用 `(note_id, COALESCE(detached_at, created_at), doc_id)` 以同时满足 GC 排序与覆盖过滤；已跑 `pnpm selfhost:bundle` 验证生成成功，按 commit-msg 守卫 `deploy/` 仅随发版提交故未纳入本卡。
服务端 0009 与本地 v9 按查询计划重建文档域索引并移除未命中索引；修复账号注销清理知识库/文档、用量估算计入文档域，并优化本地文档历史写入热路径。
