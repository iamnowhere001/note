# ADR-0026 · 维护任务交给 Cloudflare Cron（`*/10 * * * *`）

状态：采纳（2026-12-22，M38-01）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

- 维护（物理清理回收站、裁剪旧 revision / changes、清理过期 `mutation_results`、过期 `pair_tokens`、过期/已撤销 `sessions`、孤儿附件）原先由客户端同步后循环调用 `/api/v1/maintenance/run`，把服务端内部事务暴露给客户端并占用同步请求额度。
- Cloudflare Workers 免费层支持 Cron Triggers（账号最多 5 个），yaf 已在免费层验证 `*/15` 可用。

## 决策

1. Worker 导出 `default { fetch, scheduled }`，`scheduled` 调用 `runScheduled(env)`：`ensureSchema` → `handleMaintenance(env)` 执行一小步。
2. `wrangler.toml`、`wrangler.selfhost.toml` 与 `deploy/wrangler.toml`（由 `scripts/selfhost-bundle.mjs` 生成）加入：
   ```toml
   [triggers]
   crons = ["*/10 * * * *"]
   ```
3. 维护项新增：`changes` 裁剪（`created_at < 30 天` 且 `seq <= maxSeq - 2000`，单步 500）与过期/陈旧 `pair_tokens` 清理（>24h）；`MaintenanceResult.step/remaining` 增加 `changes` 与 `pairTokens`。
4. 客户端 `SyncEngine` 删除维护循环与 `maintenance` 传输方法及本地 `lastMaintenanceAt` 游标；`/api/v1/maintenance/run` 仅保留作手动/本地测试（与 Cron 调用同一函数）。

## 备选与否决理由

- 继续客户端触发：低频用户长期不触发维护、服务端状态无界增长，且把内部管理接口暴露给客户端，拒绝。
- 每小时一次：配对链接过期与 changes 裁剪延迟过大；每 10 分钟足够且远低于免费层限制，采纳。

## 兼容性与后果

- 本地 `wrangler dev --test-scheduled` 或单测可直接调用 `worker.scheduled`（`platform.test.ts` 已覆盖）。
- 现有部署升级后 Cron 自动生效；旧 `/maintenance/run` 不再被客户端主动调用，但保持可用。
