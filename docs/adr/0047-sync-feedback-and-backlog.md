# ADR-0047 · 同步反馈与大批量积压加速

- 日期：2026-12-24
- 状态：已采纳
复审：2027-04（触发：季度规则审计或相关决策调整）
- 上游：ADR-0035（单往返同步）、任务卡 `M63-01`

## 背景

线上实测：网页端首次同步 3040 条本地卡片时，页面长时间同时显示「最近同步：刚刚」和「3040 条待同步」，像同步成功却漏了数据，实际是一轮 20 条、共 152 个请求正在慢速跑。原因有三：

1. `syncOnce` 无论是否 `needsRetry` 都会把 `lastSyncAt` 写成当前时间（`applyPullPage` / `runSnapshot` 也顺带写），失败或中断被显示成刚同步过；
2. `SyncSummary` 只有计数，没有中断原因，界面只能显示笼统的「网络异常」或什么都不显示；
3. 每轮批量被 `DEFAULT_PUSH_LIMIT = 20` 封顶，大积压时只能靠 152 个往返慢慢推；设置页的待同步徽标在同步结束前也不变化。

## 决策

1. **`lastSyncAt` 只表示最近一次完全收敛的同步**：`applyPullPage` / `runSnapshot` 不再写 `lastSyncAt`；`syncOnce` 仅在 `needsRetry === false` 时写。同步中途失败保留上一次成功时间。
2. **`SyncSummary` 增加 `interrupted: 'network' | 'server' | 'retry' | 'missing' | 'snapshot' | null`**：网络异常 / 非 200 响应 / 服务端 `retry` 回执 / 附件 `missing` 未补齐 / 快照拉取失败分别归类；成功收敛为 `null`。`useSync` 把它映射成明确文案（`syncCopy.ts` 的 `syncInterruptedCopy`），写到设置页账号行下的错误提示里。
3. **进度回调**：`EngineOptions.onProgress?: (p: { pushed: number; remaining: number }) => void`，每轮结束与 `syncOnce` 收尾各回调一次（`remaining` 口径与 `remainingDirty` 一致，复用导出的 `pendingCount(store)`）。`useSync` 维护 `syncProgress`，开始同步时先给出 `{ pushed: 0, remaining: pendingCount(store) }`，结束或抛错时清空；设置页账号状态行在同步中显示「已推 X 条 · 剩余 Y 条」（尚无进展时仍为「同步中…」），并隐藏同步中过期的待同步徽标，结束后回落为待同步徽标。
4. **积压批量临时放大**：待同步合计 ≥ `BACKLOG_BOOST_MIN = 100` 时，单批上限从 `min(pushLimit, DEFAULT_PUSH_LIMIT)` 临时提升到 `min(MAX_PUSH_LIMIT, pushLimit * 2)`（默认 20 → 40）；失败退避减半后按比例同步回落（10 → 20、5 → 10）。不改 Worker `LIMITS`、不改协议：单请求 mutation 数仍在既有 `MAX_PUSH_LIMIT = 50` 上限内，服务端限流/5xx 仍走既有减半退避。稳态（积压 < 100）保持原批量。push 与 pull 仍共用同一次 `POST /api/v1/sync` 往返，不增加额外请求。

## 备选与否决理由

- **把服务端 `LIMITS.push` 从 20 提到 50**：需要重新验证免费层 10ms CPU 预算与 D1 用量，且影响所有客户端；客户端在协议硬上限内按积压自适应放大，风险局限在单端且失败可退避，暂不动服务端。
- **只在没有 dirty 时 pull / 拆出独立进度端点**：前者会把请求数从 max(N, M) 变成 N+M，后者新增协议面；进度用本地回调零协议成本。

## 兼容性与回滚

- 协议版本仍为 3，无 schema 与 wire 变化；`SyncSummary.interrupted` 与 `EngineOptions.onProgress` 为纯加法。
- 回滚：`collectBatch` 去掉积压分支即恢复 20 条封顶；`lastSyncAt` 与进度改动只影响界面显示，不影响数据收敛。