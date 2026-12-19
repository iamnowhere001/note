# packages/db

职责：两套 SQL schema 的唯一来源。
- `src/server.ts`：Cloudflare D1 迁移（`SERVER_MIGRATIONS`，当前 v1），由 `apps/worker/migrations/0001_init.sql` 同步。
- `src/local.ts`：客户端本地 SQLite 完整 schema（dirty/server_rev/local_edit_seq、tags、note_tags、notes_fts、drafts、outbox、pending_mutations 等）。

不负责：查询构建、ORM、业务逻辑（查询写在 `apps/worker/src/*` 或 sync/web 适配器里）。

## 不变量

- **已发布迁移只增不改**；新迁移追加 `m0002` 并更新 `LATEST_SERVER_SCHEMA_VERSION` 与 `migrations/NNNN_*.sql`。
- 服务端严禁 FTS / search_text / tags / note_tags / user_id；单实例单账号（account id CHECK = 1）。
- `changes` 追加式永不裁剪；旧 revision 由维护任务按 TTL 清理。
- 本地 schema 是超集，服务端没有的客户端字段不得泄露进协议。

## 入口与测试

- 入口：`src/index.ts`。
- 测试：`pnpm --filter @note/db test` 仍为占位；本地库契约测试（迁移空库→最新 / 上一版→最新、CRUD、FTS 对拍、事务回滚）在 `packages/local-db`，由根 `pnpm test:contract` 执行。
- 坑：`migrations/0001_init.sql` 必须与 `server.ts` 中 `m0001` 保持一致。
