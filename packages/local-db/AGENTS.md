# packages/local-db

职责：本地 SQLite 的 `NoteStore` 实现与契约测试（Web 端 sqlite-wasm + OPFS sahpool 使用）。
- `src/types.ts`：`SqlExecutor` 端口、`StorageFullError`、配额错误识别。
- `src/wasm-executor.ts`：sqlite-wasm `oo1.DB` → `SqlExecutor`（不静态依赖 sqlite-wasm）。
- `src/wasm.ts`：Node 测试/工具入口（静态加载 sqlite-wasm，子路径导出 `@note/local-db/wasm`）。
- `src/migrations.ts`：只增不改地执行 `@note/db` 的 `LOCAL_MIGRATIONS`，版本记在 `local_meta.schema_version`。
- `src/local-db.ts`：`LocalDb implements NoteStore`（保存点事务，可嵌套）。
- `src/notes-repo.ts` / `tags-index.ts` / `state-repo.ts`：CRUD、标签与 FTS 派生索引、pending/settings/meta/drafts。
- `src/search.ts`：`notes_fts` 召回 + 精确后过滤，结果必须与暴力匹配一致。
- `src/migrate.ts`：快照导入与 localStorage → SQLite 一次性迁移。

不负责：UI、网络同步、服务端 schema。

## 不变量

- 只依赖 `@note/core`、`@note/db`、`@note/sync` 与 sqlite-wasm；不 import DOM/React/Hono。
- 迁移只增不改；每个迁移独立事务，失败回滚不写版本号。
- `putNote` / `deleteNote` 必须在同一事务内重写 `notes_fts`、`tags`、`note_tags`。
- 搜索只返回未删除卡片；FTS 召回 + 精确后过滤的结果/顺序必须与暴力匹配一致。
- 不假装 Rust 实现完成：无 cargo 环境时明确标记阻塞。

## 入口与测试

- 入口：`src/index.ts`（不含 sqlite-wasm 静态依赖）；Node 工具用 `@note/local-db/wasm`。
- 测试：`pnpm --filter @note/local-db test`（即根 `pnpm test:contract`，跑 sqlite-wasm 契约用例）。
