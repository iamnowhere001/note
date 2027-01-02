# ADR-0054 · 文档域数据库索引、账号清理与本地历史热路径优化

状态：采纳（2026-12-24，M72-01）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

服务端 0008 与本地 v7 引入知识库/文档表后，查询计划与维护路径出现一批未覆盖的形态：

- 服务端维护按 `deleted_at` 扫 `knowledge_bases` 没有索引（全表扫描 + 临时排序）；知识库到期清理与 `kb.delete` 校验按 `kb_id` 查 `docs` 只能全表扫描（`idx_docs_tree` 是 `deleted_at IS NULL` 部分索引）；孤儿附件候选查询虽然命中 `idx_attachments_gc`，但 `doc_id IS NULL` 只能回表过滤。
- 服务端 0008 建出的 `idx_kb_list`、`idx_docs_tree`、`idx_docs_updated`、`idx_attachments_doc` 没有对应查询命中，文档每次写入都要维护它们。
- 账号注销 `deleteAllCloudData` 的表清单遗漏 `knowledge_bases` 与 `docs`，注销后仍残留知识库/文档数据；空间用量估算也只算卡片/附件/回执，漏算文档域内容。
- 本地 `listKbs` / `listDocs` 的排序与部分索引谓词不一致，`listDirtyKbs` / `listDirtyDocs` 无索引，均为全表扫描 + 临时 B-tree；本地 `idx_docs_updated` / `idx_docs_trash` / `idx_docs_parent` / `idx_attachments_doc` 没有查询命中。
- 本地文档保存每次调用 `addDocHistory` 都读取该文档全部历史正文（最多 2MB）计算大小与裁剪，再逐条删除旧行；列表读取也先全量取回再切片。

## 决策

1. **服务端迁移 0009**（`packages/db/src/server.ts` + `apps/worker/migrations/0009_docs_index_optimization.sql`）：
   - 删除未命中索引 `idx_kb_list`、`idx_docs_tree`、`idx_docs_updated`、`idx_attachments_doc`；
   - 新增 `idx_kb_trash ON knowledge_bases(deleted_at) WHERE deleted_at IS NOT NULL` 与 `idx_docs_kb ON docs(kb_id, id)`；
   - 重建 `idx_attachments_gc ON attachments(note_id, COALESCE(detached_at, created_at), doc_id)`，保持 GC 排序并覆盖 `doc_id` 过滤（`idx_attachments_doc` 删除后清理更新仍由主键定位）；保留 `idx_docs_trash`。
2. **本地迁移 v9**（TS/Rust 同一份 SQL，`packages/db/src/local.ts` + `packages/local-db/rust/src/migrations.rs`）：
   - 将 `idx_kb_list` 重建为非部分索引 `knowledge_bases(sort_order, created_at, id)`，`idx_docs_tree` 重建为非部分索引 `docs(kb_id, parent_id, sort_order, id)`，匹配本地全量列表排序；
   - 新增 `idx_kb_dirty ON knowledge_bases(local_edit_seq, updated_at) WHERE dirty = 1` 与 `idx_docs_dirty ON docs(local_edit_seq, updated_at) WHERE dirty = 1`；
   - 删除未命中本地索引 `idx_docs_updated`、`idx_docs_trash`、`idx_docs_parent`、`idx_attachments_doc`；
   - `doc_history` 增加 `bytes` 列（迁移回填 UTF-8 字节数）并把 `idx_doc_history_doc` 扩展为覆盖 `bytes`。
3. **本地历史写入热路径**（`packages/local-db/src/doc-history-repo.ts`）：`addDocHistory` 只读取最新一条比较去重/60s 合并，普通写入用 `COUNT/SUM(bytes)` 判断是否需要裁剪；超限时仅读 id/bytes 计算保留集并一条 `DELETE ... NOT IN` 删除；`listDocHistory` 在 SQL 中 `LIMIT`；新条目交给自增主键，不再全表求 `MAX(id)`。
4. **Worker 清理与估算**：`deleteAllCloudData` 表清单补上 `knowledge_bases` 与 `docs`；`handleUsage` 将知识库/文档的标题、正文与附件 JSON 字节计入 `approxDbBytes`（响应结构不变）。
5. **不改同步协议与 API 语义**：无新实体、无字段语义变化；仅索引、内部清理修正、用量估算与本地历史存储细节。

## 备选与否决理由

- 保留部分索引并给每个查询补 `WHERE deleted_at IS NULL`：会改变本地列表返回集合（当前列表含回收站对象供 UI 与同步使用），且三处页面调用方都依赖全量视图；否决。
- 只给服务端 `knowledge_bases` 加索引而不重排文档域索引：会继续为无查询命中的索引支付每次写入维护成本，与 ADR-0031 的按查询计划治理原则不一致；否决。
- 通过 `note_attachments`/附件引用表消除 `json_each` 扫描：涉及新表与同步维护面，超出本轮索引/清理优化范围；留待后续 ADR。

## 兼容性与后果

- 服务端 0009 纯索引与清理行为修正，老客户端/旧部署升级后由自迁移自动应用；本地 v9 为增量迁移（新列有默认值与回填），TS 与 Rust parity 测试锁定 SQL。
- 不新增依赖、不改首屏预算；本地历史写入从读取全量正文降为读最新一条 + 聚合大小，文档保存更稳定。
- 账号注销会一并清空知识库/文档；旧版本注销遗留的数据在新版本再次注销时一并清除。

## 验收与回滚

- Worker 迁移测试断言 0009 索引集合、空库/上一版升级保留数据，以及维护/知识库清理/孤儿附件候选查询`EXPLAIN QUERY PLAN` 命中目标索引且无临时排序；维护测试覆盖到期知识库清理后文档与附件引用解除。
- 账号删除测试写入知识库/文档后注销，断言两表清空；用量测试断言新增文档使 `approxDbBytes` 至少增加正文长度。
- local-db TS/Rust 契约测试断言 v9 索引集合与 `doc_history.bytes` 回填，列表/脏队列查询计划无临时排序，文档历史 60s 合并/30 条稀疏化/2MB 上限行为不变且普通保存不读全量行。
- `pnpm verify` 全绿，`pnpm selfhost:bundle` 刷新 `deploy/`。
- 回滚：迁移只能前滚追加（不能改历史迁移）；如需回退索引可新增后续迁移恢复旧索引。账号删除与用量估算为独立代码回退点。
