# M60-01 · 同步单往返：`POST /api/v1/sync`（P0）

何时读我：改 `apps/worker/src/sync.ts`、`packages/sync/src/engine.ts` 的同步主循环或 `apps/web/src/api/api.ts` 的同步传输时。上游：ADR-0035、ADR-0023。

## 目标

把「先 push 循环、再 pull 循环」收敛为单循环：每轮一次 `POST /api/v1/sync` 同时提交一批出站并拉取一页变更，减少往返与重复的失败分支；协议保持 v3（纯加法），旧端点与未升级 Worker 可回退。

## 非目标

不改冲突裁决、状态机三字段语义与表结构；不改附件/设置语义（P2 再动附件）；不改旧 push/pull 端点行为。

## 验收标准（可测）

- [x] `packages/core`：新增 `SyncResponse`（`results` + pull 字段）与 `syncRequestSchema`；`PROTOCOL_VERSION` 仍为 3。
- [x] Worker：`handleSync(env, body, sessionDeviceId)` 先 push（有 mutation 时）再 pull；`mutations` 为空/省略时只 pull；单条非法 mutation 返回 `invalid` 且不影响 pull；`deviceId` 不一致 403；路由 `POST /api/v1/sync` 接通；旧 `/sync/push`、`/sync/pull` 仍通过原测试。
- [x] 客户端：`SyncTransport` 为 `{ sync, snapshot }`；`httpTransport.sync` 在 `/api/v1/sync` 404 时回退旧 push+pull 并合并响应；`makeTransport` 同步更新。
- [x] `SyncEngine.syncOnce`：单循环实现；`reset`/`minCursor` 触发清空 + 快照重建；批量 push 仍为 `limit` 分批；`needsRetry`、401/426、限额减半与恢复语义保持；`summary` 字段不变。
- [x] 测试：Worker `/api/v1/sync` 新用例（单请求推送+拉取、只拉取、非法 mutation、403）；同步引擎新增「单往返同时推送并应用远端变更」用例；现有 `packages/sync` 与 worker 测试全部通过。
- [x] 文档：ADR-0035、spec §5.7 / §6.5 / §6.8、`spec-index.md` 行号、`packages/sync/AGENTS.md`、`apps/worker/AGENTS.md` 更新；`pnpm verify` 全绿。

## 涉及文件（预期）

`packages/core/src/schemas.ts`、`packages/sync/src/{engine,test-fixtures,index}.ts`、`packages/sync/src/engine.*.test.ts`、`apps/worker/src/{sync,app}.ts`、`apps/worker/src/sync.test.ts`、`apps/worker/src/engine.integration.test.ts`、`apps/worker/src/test/harness.ts`、`apps/web/src/api/api.ts`、`docs/{adr/0035-sync-single-roundtrip.md,spec/Note-产品与技术方案-v3.0.md}`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：合并循环后 pull 页与 push 回执在同一次同步里交错，需保持「先回执后拉取」「reset 后重走快照」顺序；测试假传输需同时模拟 push/pull 回调。

## 实际改动与偏差



（完成后补）
完成：新增 POST /api/v1/sync（handleSync 先 handlePush 后 handlePull 合并响应；旧 /sync/push、/sync/pull 保留兼容）、core SyncRequest/SyncResponse、客户端 SyncTransport 收敛为 sync+snapshot（404 回退旧 push+pull）、SyncEngine 重写为单循环（MAX_SYNC_ROUNDS=400，先回执后拉取，reset 重走快照）。
验证：packages/sync 单测、worker 全部测试、web syncTransport 2 例与 dedupeActions 3 例通过。
偏差：协议仍 v3 纯加法；httpTransport legacySync 补显式返回类型。
