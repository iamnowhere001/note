# M66-03 · Web 文档数据层：store/docs store、hooks、outbox 接入、离线可写、本机历史与偏好

何时读我：实现/评审知识库文档的 Web 本地数据层时。上游：`docs/design/knowledge-base-docs.md` §5.2、§5.3、§6.4、§8.4；依赖：M66-02（ADR-0050）。

## 目标

打通 Web 端文档域的本地读写通路：LocalDb 实现 `DocsStore`（知识库/文档/待发/`local_meta`/`docs_fts`/`doc_history`），Web 镜像 store 与 SQLite Worker/桌面 IPC 持久化文档域操作，SyncEngine 接入 `docsStore`；提供纯逻辑写入动作与 React hook，保证离线可写并在联网后收敛；实现本机历史（60s 合并、内容相同不新增、30 条/2MB 上限与旧条稀疏化）和本机偏好键。

## 非目标

不做知识库/文档/编辑器/历史 UI 与路由（M68-01/02/05）；不做 docs 搜索查询与 UI（M69-01）；不做导出/导入/备份（M69-02）；不改 Rust LocalDb 文档 CRUD（M69-01/后续 parity 卡），不新增运行时依赖。

## 验收标准（可测）

- [x] `LocalDb` 实现 `DocsStore`：kb/doc 往返与 dirty 排序、待发 kb/doc（含 delete）往返与 `entity_type` 隔离、`local_meta` 往返、`resetDocsData` 只清文档域；`clearAll` 同时清文档域与 `doc_history`。
- [x] 文档写入同步维护 `docs_fts`（标题 + 去 Markdown 正文经 bigram 索引，删除/更新清理旧行）；正文未变不重建索引。
- [x] 本机历史：60s 内合并、内容相同不新增、30 条且单篇 ≤2MB、超限丢最旧并稀疏化旧条；支持命名/单条删除，且不进入导出/备份。
- [x] Web 镜像 store（SQLite Worker / 桌面 IPC / localStorage 回退）实现文档域读写与 `docRevision`，快照携带文档域数据；`useSync` 传入 `docsStore` 并统计文档待同步数。
- [x] `domain/docs` 本地写入动作（建/改/软删知识库与文档、恢复、移动）同一次落库内更新实体、`docs_fts`、`doc_history`（按需）与 `pending_mutations`；典型文档本地写 < 50ms（基准断言留足余量）。
- [x] 单测覆盖离线写后联网收敛（InMemory/SQLite + 假 Worker 或 SyncEngine），本机偏好键（`docs_last_read`、`docs_tree_state:<kbId>`、`docs_view_mode`、`docs_outline_open`）可读写且不入导出。
- [x] `pnpm check`、`pnpm verify` 全绿（首屏预算不超 200KB）。

## 涉及文件（预期）

`packages/local-db/src/{docs-repo.ts,doc-history-repo.ts,docs-index.ts,state-repo.ts,local-db.ts,index.ts,local-db.test.ts}`、`packages/sync/src/{docs-store.ts,index.ts}`、`apps/web/src/{store/*,hooks/useDocsStore.ts,domain/docs/*,app/bootstrap*}`、本卡与索引。

## 估时 / 风险

大卡：按「LocalDb 文档域 → Web store/worker/镜像 → domain 动作与 hooks/离线收敛」分 3 个 commit（同卡引用），单 commit ≤30 文件 / 2000 行；风险：Web 首屏包体（避免引入 zod/新依赖）、Worker 批量事务、本机历史字节裁剪边界。

## 实际改动与偏差



- 实际 3 个代码提交：LocalDb/Core/Sync 文档域与 v8 迁移 / Web 镜像 store+Worker 持久化+首屏懒挂载 / 文档本地写动作、偏好与 hooks。
- 发现 `pending_mutations.note_id` 原唯一索引会阻止卡片与 kb/doc 同 id 待发并存：新增本地迁移 v8，唯一键改为 `(entity_type, note_id)`，TS/Rust parity 同步升至 8。
- 首屏预算：文档域镜像实现拆到 `store/mirror-docs.ts`，由 bootstrap 在启动完成后异步挂载；同时将仅桌面端使用的 `UpdateIndicator` 改为按需加载（`app/lazyViews.ts`），首屏 JS 回落至 199.0KB。
- localStorage 回退文档存储拆到 `store/local-storage-docs.ts` 并按需加载，导出/备份仅包含 note 域；`useSync` 已传入 `docsStore`。
- 未做：Rust LocalDb 文档 CRUD、文档 UI/搜索/导出（按卡内非目标留待 M68/M69）。
- 验证：`pnpm check`、`pnpm test:contract`、`pnpm verify` 全绿（首屏 JS 199.0KB / 200.0KB，CSS 14.7KB / 15.0KB）。
完成 LocalDb DocsStore、Web 镜像/Worker 文档域持久化、离线写动作与偏好/本机历史；首屏预算回落 199.0KB，pnpm verify 全绿。
