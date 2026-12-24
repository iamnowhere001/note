# M63-01 · 同步反馈与大批量积压加速

> 状态（2026-12-24）：已完成。上游：ADR-0047（同步中反馈与积压加速）。

何时读我：核对同步失败显示、「最近同步」语义、同步进度文案或大批量首次同步批量时。

## 目标
同步不把失败显示成「刚刚」；大批量同步时能看到已推 / 剩余；积压时每轮批量临时放大，减少首同步请求数。

## 非目标
不改 Worker `LIMITS` 与协议版本；不改冲突裁决与 pull 游标语义；不新增网络端点。

## 验收标准（可测）
- [x] `syncOnce` 仅完全收敛时写 `lastSyncAt`；中断返回 `interrupted`（network / server / retry / missing / snapshot），`applyPullPage` 与 `runSnapshot` 不再写 `lastSyncAt`。
- [x] 引擎测试：中断时 `lastSyncAt` 保持旧值且 `interrupted` 正确；成功后更新；`onProgress` 每轮汇报已推与剩余并收敛到 0；积压 ≥100 时首批出站上限为 40（退避后按比例回落），<100 时保持 20。
- [x] `useSync` 把中断映射成 `syncCopy.ts` 文案写入 `syncError`，并暴露 `progress`；设置页账号行同步中显示「已推 X 条 · 剩余 Y 条」，隐藏过期待同步徽标，结束后回落。
- [x] 文案进 `syncCopy.ts` / `settingsCopy.ts`，`settingsCopy.test.ts` 覆盖；`pnpm verify` 全绿。

## 实际改动与偏差


积压批量取 `pushLimit * 2`（默认 20 → 40、退避后 10 → 20），未直接顶到协议上限 50，留一档余量；boost 在 `syncOnce` 开头判定，避免剩到 99 条时中途跳回 20。未改动 pull 结构与 Worker 限额（push+pull 共用一次往返，无额外请求）。`SyncUiState` 新增 `progress` 字段。

## 涉及文件
`packages/sync/src/engine.ts`（+新测试）、`apps/web/src/hooks/useSync.ts`、`apps/web/src/types.ts`、`apps/web/src/App.tsx`、`apps/web/src/components/SettingsSyncConnected.tsx`、`apps/web/src/design/syncCopy.ts`、`apps/web/src/design/settingsCopy.ts(+test)`、`docs/adr/0047-sync-feedback-and-backlog.md`、本卡与索引。
同步反馈：仅完全收敛时更新「最近同步」，中断按 network/server/retry/missing/snapshot 显示原因；新增 onProgress 与设置页「已推 X 条 · 剩余 Y 条」。积压 ≥100 时单批 20→40（退避后按比例回落），未改协议与 Worker 限额。
