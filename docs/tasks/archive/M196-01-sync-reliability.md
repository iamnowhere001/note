# M196-01 · 三端同步可靠性：请求超时、失败退避、前台/网络事件触发与错误反馈

档位：L
何时读我：调整同步请求超时、失败重试节奏、Android / 桌面生命周期触发或同步失败文案时。上游：三端同步体验计划 P0（用户选 A，先做 P0）；依赖：无。

## 目标

1. **同步链路请求超时**：`/api/v1/sync`、`/api/v1/sync/snapshot`、附件上传 / 下载、云端备份请求全部带 `AbortSignal.timeout`；超时归为可重试网络中断，`syncing` 在 `finally` 复位，手动「立即同步」始终可用。
2. **失败指数退避**：同步失败后自动重试 15s → 30s → 60s → 120s（带抖动、封顶 120s）；成功、手动触发、回到前台、网络恢复时立即重置并尽快同步。不再固定 15s 硬轮询。
3. **生命周期触发**：Android 原生接入 `onResume` 与 `ConnectivityManager` 回调，经统一 JS 桥触发同步并上报在线状态；Web / 桌面补 `focus` / `pageshow` 兜底。
4. **错误反馈可读**：失败文案区分离线、连接超时、服务不可达与其他中断，并带待同步条数；失败不更新「最近同步」。
5. **非目标**：不改同步协议 / schema / 服务端；不做 Android 后台定时同步；不新增运行时依赖。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 引擎区分超时中断 | `packages/sync/src/engine.ts`、`engine.feedback.test.ts` | 单测 | 无 |
| 2 | 请求超时常量与接入 | `api/http.ts`、`api/api.ts`、`api/syncTransport.test.ts` | 单测 | 无 |
| 3 | 退避纯函数与单测 | `app/syncBackoff.ts` + test | 单测 | 无 |
| 4 | useSync 退避调度、触发与文案分类 | `hooks/useSync.ts`、`design/syncCopy.ts`、`syncCopy.test.ts` | 单测 + E2E | 1–3 |
| 5 | Android 原生生命周期与 JS 桥 | `MainActivity.kt`、`app/nativeLifecycle.ts` + test | 单测 + 构建校验 | 无 |
| 6 | E2E 与质量门 | `e2e/sync-simplify.spec.ts`、`pnpm verify` | 实跑 | 1–5 |

## 验收标准（可测）

- [x] `SyncEngine` 在 transport 抛 `TimeoutError` 时返回 `needsRetry: true, interrupted: 'timeout'`；普通网络错误仍为 `network`
- [x] `httpTransport.sync / snapshot / legacy push / pull`、`uploadFile / downloadFile / uploadBackup` 均传 `AbortSignal`；`httpTransport` 单测断言
- [x] `syncBackoff` 单测：连续失败 1–5 次延迟落在 15s / 30s / 60s / 120s 的抖动区间且封顶；成功重置
- [x] `useSync`：失败后不再按固定 15s 轮询，按退避调度；手动同步 / 前台 / 网络恢复重置；`syncing` 在请求超时后复位
- [x] `syncFailureNotice` 单测覆盖离线 / 超时 / 网络 / 服务端四类且带待同步条数
- [x] `nativeLifecycle` 单测：Android 壳注册 `__noteNativeForeground` / `__noteNativeNetwork`，前台与网络恢复触发回调，清理后移除
- [x] `MainActivity.kt` 增加 `onResume` 回调与 `ConnectivityManager.NetworkCallback`（含初始在线查询桥）
- [x] `e2e/sync-simplify.spec.ts`：预期中断横幅文案带待同步条数；`pnpm verify` 全绿

## 涉及文件

`packages/sync/src/engine.ts`、`apps/web/src/api/{http,api}.ts`、`apps/web/src/app/{syncBackoff,nativeLifecycle}.ts`、`apps/web/src/hooks/useSync.ts`、`apps/web/src/design/syncCopy.ts`、`apps/mobile/src-tauri/gen/android/app/src/main/java/com/note/mobile/MainActivity.kt`、相关测试与 `e2e/sync-simplify.spec.ts`、`CHANGELOG.md`

## 规模 / 风险

约 14 文件 / ~420 行；风险：退避调度与手动 / 前台 / 网络恢复的竞态，Android 原生 Kotlin 无法在本机真机实跑（以代码审查 + 单测桥接层覆盖）。

## 验收证据

- 超时中断分类：`packages/sync/src/engine.feedback.test.ts`（6 passed，新增 `TimeoutError` → `needsRetry: true, interrupted: 'timeout'`、`lastSyncAt` 不更新）。
- 请求超时接入：`apps/web/src/api/syncTransport.test.ts`（4 passed，sync / snapshot 的 fetch 带 `AbortSignal`，`AbortSignal.timeout` 以 `SYNC_TIMEOUT_MS` / `SNAPSHOT_TIMEOUT_MS` 调用）；`http.ts` / `api.ts` / `accountApi.ts` 同步、快照、legacy push/pull、附件上传下载、备份分片 / 删除 / 完成均带 signal。
- 退避纯函数：`apps/web/src/app/syncBackoff.test.ts`（3 passed：健康 15s、失败阶梯 15/30/60/120s ±15% 抖动封顶、`failures<=0` 复位）。
- 失败文案：`apps/web/src/design/syncCopy.test.ts`（5 passed：离线 / 超时 / 网络 / 服务端 + 待同步条数）。
- 原生桥：`apps/web/src/app/nativeLifecycle.test.ts`（3 passed：Android 壳注册 `__noteNativeForeground` / `__noteNativeNetwork`，回调触发与 cleanup 移除；非 Android 空操作）。
- 调度与反馈 E2E：`e2e/sync-simplify.spec.ts` 新增「同步中断（M196-01）」通过（503 → 横幅「同步服务暂时不可用，稍后会自动重试」，写卡片后为「… · 1 条待同步」，点「重试」立即再请求）；该文件其余 4 条、`e2e/mobile-sync.spec.ts` 7 条、`mobile-shell.spec.ts` + `settings-platform.spec.ts` 共 61 条全绿。
- `MainActivity.kt`：`onResume` 调 `__noteNativeForeground`，`ConnectivityManager.NetworkCallback`（onAvailable / onLost / onCapabilitiesChanged）+ `NetworkBridge.isOnline()` 初始在线查询桥；本机无 Android SDK，未做 Gradle 编译与真机验证（见偏差）。
- 质量门：`pnpm verify` → `VERIFY_OK`（guards / check / test:sync / test:contract / test:desktop / build / verify:budget / docs-facts 全过）。

## 实际改动与偏差



- `packages/sync/src/engine.ts` 增加 `'timeout'` 中断类别；`isTimeoutError` 放 `packages/sync/src/errors.ts` 并由 engine 再导出（保持 engine.ts ≤ 600 行）。`useSync.ts` 为满足 ≤ 400 行红线拆出 `hooks/useBackup.ts` 与 `app/syncRhythm.ts`，行为等价。
- 偏差 1：Kotlin 原生改动未在本机编译 / 真机验证（无 Android SDK），以 JS 桥单测 + 代码审查覆盖；需 Android 发布构建确认。
- 偏差 2：`pnpm verify:full` 未在本轮刷新证据门——工作区含并行任务的未提交改动（`AccountSecurityPanel.tsx` 去掉账号卡入口但 `e2e/sync-simplify.spec.ts` 仍断言「账号与安全」按钮），全量 E2E 会因该无关用例失败；以 `pnpm verify` 全绿 + 相关 E2E 全量替代，待并行改动落地后重跑 `verify:full`。
同步超时接入、失败退避与生命周期触发 + 失败文案与待同步条数；相关单测 25 条与 E2E 全绿（verify:full 因并行未提交改动未刷新，见卡尾偏差）。
