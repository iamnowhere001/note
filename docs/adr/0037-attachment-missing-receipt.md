# ADR-0037 · 附件就绪合流：服务端 `missing` 回执替代客户端前置选批

状态：采纳（2026-12-23，M60-03）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

附件采用「先 PUT 字节到 R2/D1 blobs，再 push 引用它的卡片」：客户端为 `SyncEngine` 注入 `isAttachmentReady(ids)`，选批阶段跳过附件尚未上传完成的卡片（`outbox.ts` / `engine.ts` 的筛选条件），避免服务端对未上传附件返回终态 `invalid` 而把卡片永久屏蔽。代价是：

- 就绪判定散落在客户端选批里（`readyDirtyNotes` 与 `hasOutgoing` 都要带同一个过滤条件），每张带图卡片都要等客户端本地状态「猜」对了才入批；
- 服务端在附件缺失时返回 `invalid`（终态、写入「同步被拒绝」屏蔽），而它实际是可重试的暂态；客户端若因本地登记表丢失/损坏误判就绪，卡片会被永久屏蔽直到再次编辑。

## 决策

1. **协议 v3 纯加法**：`PushStatus` 增加 `'missing'`；`PushResult` 增加可选 `missing?: string[]`（缺失的附件 id）。服务端 `planNotePut` 在引用未知附件时返回 `{ mutationId, status: 'missing', missing }`，不再返回 `invalid`，也不写 `mutation_results`（补齐附件后用同一 `mutationId` 重推会被正常裁决）。
2. **客户端**：
   - `applyNoteResult` 的 `missing` 分支保留待发（同一 `mutationId`）、不屏蔽、不通知（暂态）；返回新 outcome `'missing'`。
   - `SyncEngine` 去掉 `isAttachmentReady` 前置选批：`OutboxState` 只按 `blocked` 过滤；`collectBatch` / `hasOutgoing` 不再判断附件。
   - `EngineOptions` 增加 `onMissingAttachments?: (ids: string[]) => Promise<boolean> | boolean`：收到 `missing` 回执时调用（Web 端注入 `flushAttachments` + 上传登记表复核），返回 `true` 时下一轮用原 `mutationId` 重推；返回 `false` / 抛错 / 未注入时置 `needsRetry` 并暂停本轮后续出站（已返回的 pull 页仍照常应用）。同一次 `syncOnce` 内同一批最多补传重推 2 次，避免异常 hook 造成空转。
3. **Web 接线**（`useSync`）：移除向 `SyncEngine` 注入的 `isAttachmentReady`，改为注入 `onMissingAttachments`：调用 `flushAttachments(baseUrl)`，再用 `attachment-registry.isAttachmentReady(ids)` 复核是否真的补齐；`flushAttachments` 仍保留在 `runSync` 开头（首轮尽量少一次 missing 往返）。

## 备选与否决理由

- **保留服务端 `invalid` 并把 `isAttachmentReady` 前置判定也保留**：两个判定源长期不一致，且服务端仍把暂态当终态。否决。
- **让 `/api/v1/sync` 直接接收附件字节（multipart）**：字节上限、R2 直传、断点重试都要重做，收益仅是省一次往返。留作后续候选。
- **新增 `attachments/commit` 批量确认端点**：多一个端点与状态，当前 `missing` 回执已足够。

## 兼容性与后果

- 新 Worker 对旧的「附件缺失」调用方从 `invalid` 变为 `missing`：旧客户端不认识该状态会落入 `applyNoteResult` 的 `default: retry` 分支（保留待发、下轮重试），不会丢数据、不会屏蔽卡片；仍兼容。
- `/api/v1/sync/push` 与 `/api/v1/sync` 共用 `handlePush`，旧端点同样返回 `missing`。
- 新客户端配旧 Worker：旧 Worker 仍返回 `invalid`，`applyNoteResult` 的 `invalid` 分支保持原语义（屏蔽卡片并提示）。
- 新增 / 改动：`packages/core/src/schemas.ts`、`packages/sync/src/{apply,outbox,engine}.ts`、`apps/worker/src/{push-plan-ops,push-plan}.ts`、`apps/web/src/hooks/useSync.ts`；不改表结构。