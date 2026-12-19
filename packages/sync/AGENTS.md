# packages/sync

职责：本地状态机与同步编排——`store.ts`（`NoteStore` 端口 + `InMemoryStore` + 快照/本地编辑函数）、
`engine.ts`（`SyncEngine`：push/pull、自适应减半与恢复、每日维护）、`apply.ts`（push 回执应用规则）、
`errors.ts`（`AuthError` / `ProtocolError`）。

不负责：网络传输（`apps` 注入 `SyncTransport`）、UI、附件字节、SQLite 实现。

## 不变量

- 重试永远复用同一 `mutationId`；服务端据此幂等。
- **push 期间的新编辑不被覆盖**：`localEditSeq > pending.editSeq` 时保留本地字段并保持 `dirty`，`serverRev` 只前进到结果 rev。
- **pull 不覆盖 dirty 卡片**，也不推进其 `serverRev`（旧 base 交给服务端做三方合并/冲突裁决）。
- `conflict`：原卡片干净落到 `remote.rev + 1`；冲突副本 rev 1 干净落地；本地更新的编辑转移到副本继续 dirty。
- `gone`：删除本地原卡片，副本正常落地，通知 `gone`；`invalid`：移出队列并屏蔽直到再次编辑。
- 批量默认 3 push / 50 pull（受服务端 `limits` 上限约束）；失败减半，连续成功缓慢恢复（`RESTORE_AFTER`）。
- 纯 TS：禁止 import DOM/React/Hono/Cloudflare SDK/node:*，测试除外。

## 入口与测试

- 入口：`src/index.ts`。
- 测试：`pnpm --filter @note/sync test`；回归：`pnpm test:sync`（含 Worker 集成收敛用例）。
- 测试共用工厂在 `src/test-fixtures.ts`；改语义先改 `engine.push.test.ts` / `engine.pull.test.ts` + ADR。
- 坑：退避状态不落盘（`InMemory` 之外的持久化由 `NoteStore` 实现方负责 meta）。
