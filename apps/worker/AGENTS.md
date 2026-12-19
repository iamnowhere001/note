# apps/worker

职责：Cloudflare Worker（Hono 5）上的 `/api/v1/*`：鉴权/会话、push（CAS + 幂等 + 合并/冲突/冲突副本）、
pull（`changes` 游标分页）、附件 R2、设备管理、逻辑备份分片、每日维护、`/api/v1/me` 等。
入口 `src/index.ts`；Hono 装配在 `src/app.ts`；领域逻辑在 `push.ts`、`setting.ts`、`adjudicate.ts`、
`pull.ts`、`notes.ts`、`auth.ts`、`files.ts`、`backups.ts`、`maintenance.ts`。

不负责：搜索、标签解析、备份打包、清理编排（全部在客户端；服务端无 FTS/派生数据）。
不 import 本地 SQLite 实现（`@note/db` 的 `local` 部分）。

## 不变量

- 单实例单账号；所有受保护接口经 `authenticate` 中间件，Web 用 HttpOnly Cookie，桌面用 Bearer token。
- 协议头 `X-Note-Protocol`：低于 `MIN_PROTOCOL` 返回 426；高于服务端按兼容处理。
- push 单 mutation 一个 D1 `batch`；`mutation_results` 保证重复 `mutationId` 返回 `duplicate`。
- 并发用 `note_revisions(note_id, rev)` 显式 CAS；冲突返回原卡片（`remote.rev + 1`）+ 冲突副本（rev 1，`conflict_of`）。
- 删除是软删除；清理会物理删除并让迟到写得到 `gone` + 冲突副本；`changes` 永不裁剪。
- 免费层：每请求 CPU P95 < 6ms（含 D1 执行/序列化）；默认 `LIMITS = { push: 3, pull: 50 }`，改上限不加协议。
- 错误响应统一 `{ error, message }`；不向客户端泄露 SQL/堆栈/密钥；`SETUP_TOKEN` 只从 secret 读取。
- `wrangler.toml` 不含真实账号资源 ID；`wrangler.selfhost.toml` 已 gitignore。

## 测试与部署

- `pnpm --filter @note/worker test`（`src/test/harness.ts` + `node-d1.ts`（node:sqlite 适配 D1）+ `fake-r2.ts`）。
- 测试用例：`sync.test.ts`（裁决/CAS/幂等/pull）、`api.test.ts`（鉴权/CORS/文件/备份/维护/协议）、
  `engine.integration.test.ts`（双设备收敛、清理后迟到写、设置同步）。
- 本地：`pnpm --filter @note/worker exec wrangler d1 migrations apply note-db --local` 后 `pnpm dev:worker`。
- 坑：`c.req.param()` 可能为 `undefined`；`nodejs_compat` 已开；CORS 在 `app.ts` 中间件统一处理（含原始 Response）。
