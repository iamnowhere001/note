# M60-03 · 附件就绪合流：服务端 `missing` 回执（P2）

何时读我：改 `apps/worker/src/push-plan-ops.ts` 的附件校验、`packages/sync/src/{apply,outbox,engine}.ts` 的附件/待发逻辑或 `apps/web/src/hooks/useSync.ts` 的附件注入时。上游：ADR-0037（依赖 ADR-0035 / ADR-0036）。

## 目标

把「附件是否就绪」从客户端选批前置过滤，改为服务端在 push 回执里明确返回 `missing` + 缺失 id：客户端保留同 `mutationId`、调用注入的补齐钩子，补齐后下一轮重推；服务端不再把可重试的暂态当终态 `invalid`。

## 非目标

不做附件字节 multipart 随卡片上传；不改 R2/D1 blobs 存储与 PUT 契约；不改 `invalid` 对真正非法 payload 的语义；不动 UI 文案（不新增 Toast）。

## 验收标准（可测）

- [x] 协议：`PushStatus` 增加 `'missing'`、`PushResult.missing?: string[]`（协议仍 v3，纯加法）。
- [x] Worker：`planNotePut` 对未知附件返回 `{ status: 'missing', missing: [ids] }`，不写 `mutation_results`；附件补齐后用同一 `mutationId` 重推返回 `applied`；`/api/v1/sync` 与 `/api/v1/sync/push` 行为一致。
- [x] 客户端 apply：`missing` 保留待发、不屏蔽、不通知；`invalid` 仍按原语义屏蔽并通知。
- [x] `SyncEngine`：移除 `isAttachmentReady` 选批过滤；新增 `onMissingAttachments` 钩子；钩子返回 `true` 下一轮同 `mutationId` 重推成功；返回 `false`/抛错/未注入时 `needsRetry=true`、暂停出站但拉取页照常应用；同一次同步补传重推最多 2 次。
- [x] Web：`useSync` 移除 `SyncEngine.isAttachmentReady`，改为 `onMissingAttachments`（`flushAttachments` + 登记表复核）；`App.tsx` 接线不变。
- [x] 测试：`packages/sync` 用例覆盖 missing → 补齐重推成功 / 补齐失败暂停；Worker 用例覆盖 missing → PUT 附件 → 同 mutationId 重推 applied；全部现有测试通过。
- [x] 文档：ADR-0037、spec §5.9 / §6.3 / §6.4 / §6.7、`packages/sync/AGENTS.md`、`apps/worker/AGENTS.md`；`pnpm verify` 全绿。

## 涉及文件（预期）

`packages/core/src/schemas.ts`、`packages/sync/src/{apply,outbox,engine,test-fixtures,engine.push.test}.ts`、`apps/worker/src/{push-plan-ops,push-plan}.ts`、`apps/worker/src/sync-roundtrip.test.ts`、`apps/web/src/hooks/useSync.ts`、`docs/adr/0037-attachment-missing-receipt.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：hook 未返回或服务端持续 missing 时的空转（已用「同次同步最多补传重推 2 次」兜底）；Web 端 `flushAttachments` 失败必须返回 false 才会暂停，不能用 `catch` 吞掉后误报成功。

## 实际改动与偏差



（完成后补）
完成：PushStatus 增 missing（PushResult.missing 列缺失附件 id），planNotePut 缺附件返回 missing 不写 mutation_results；apply 保留同 mutationId 不屏蔽，engine 增 onMissingAttachments（同次补传重推最多 2 次，失败则暂停出站+needsRetry），outbox 去掉 isAttachmentReady 前置过滤；useSync 改注入 onMissingAttachments（flushAttachments + 登记表复核）；flomo 测试传输改 sync/snapshot。
验证：packages/sync 37 例、worker 84 例（含 missing→PUT 附件→同 mutationId 重推 applied、双设备集成）、web syncTransport/dedupeActions/flomo 16 例、pnpm check 全绿。
偏差：旧 Worker 的 invalid 在新客户端仍按原语义屏蔽并提示；新 Worker 的 missing 旧客户端落入 default retry（保留待发）。
