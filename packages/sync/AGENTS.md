# packages/sync

职责：本地状态机与同步编排——`store.ts`（`NoteStore` 端口 + `InMemoryStore` + 快照/本地编辑函数）、
`engine.ts`（`SyncEngine`：单往返同步循环、自适应减半与恢复、每日维护）、`apply.ts`（push 回执应用规则）、
`outbox.ts`（统一出站批次：delete 待发 → dirty 卡片 → setting，`OutboxItem` 自带回执 apply）、
`errors.ts`（`AuthError` / `ProtocolError`）。

不负责：网络传输（`apps` 注入 `SyncTransport`）、UI、附件字节、SQLite 实现。

## 不变量

- 重试永远复用同一 `mutationId`；服务端据此幂等。
- **push 期间的新编辑不被覆盖**：`localEditSeq > pending.editSeq` 时保留本地字段并保持 `dirty`，`serverRev` 只前进到结果 rev。
- **pull 不覆盖 dirty 卡片**，也不推进其 `serverRev`（旧 base 交给服务端做三方合并/冲突裁决）。
- `conflict`：原卡片干净落到 `remote.rev + 1`；冲突副本 rev 1 干净落地；本地更新的编辑转移到副本继续 dirty。
- `gone`：删除本地原卡片，副本正常落地，通知 `gone`；`invalid`：移出队列并屏蔽直到再次编辑；`missing`（ADR-0037）：保留同 `mutationId` 待发、不屏蔽，调 `onMissingAttachments` 补齐后下轮重推（同次最多 2 次，补齐失败 → `needsRetry` + 暂停出站）。
- 同步循环（ADR-0035）：每轮一次 `transport.sync(deviceId, mutations, cursor, limit)`（单往返 = 一批出站 + 一页拉取）；先应用 push 回执再应用 pull 页；`cursor=0` 先走 `snapshot`；`reset`/`minCursor` 触发清空重走快照。
- 选批唯一口径是 `selectOutbox`（`hasOutgoing` 复用同一组筛选，只过滤 `invalid` 屏蔽）；不前置判断附件是否就绪，缺失由服务端回 `missing`（ADR-0037）。
- 批量默认 3 push / 50 pull（受服务端 `limits` 上限约束）；失败减半，连续成功缓慢恢复（`RESTORE_AFTER`）。
- 纯 TS：禁止 import DOM/React/Hono/Cloudflare SDK/node:*，测试除外。

## 入口与测试

- 入口：`src/index.ts`。
- 测试：`pnpm --filter @note/sync test`；回归：`pnpm test:sync`（含 Worker 集成收敛用例）。
- 测试共用工厂在 `src/test-fixtures.ts`；改语义先改 `engine.push.test.ts` / `engine.pull.test.ts` + ADR。
- 坑：退避状态不落盘（`InMemory` 之外的持久化由 `NoteStore` 实现方负责 meta）。
