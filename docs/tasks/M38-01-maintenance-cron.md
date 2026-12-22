# M38-01 · 维护 Cron 化

何时读我：改 `apps/worker/src/index.ts` 的 `scheduled`、维护项或 wrangler 触发器时。上游：`docs/design/sync-friendliness-plan.md` §4.6；ADR-0026。

## 目标
把维护任务从客户端同步后调用 `/api/v1/maintenance/run` 改为 Cloudflare Cron Trigger 每 10 分钟自动执行一小步，并在维护中加入 changes 裁剪与过期配对链接清理。

## 非目标
不使用 Durable Objects / Queues；不删除 `/api/v1/maintenance/run`（保留手动/测试）。

## 验收标准（可测）
- [x] `index.ts` 导出 `runScheduled(env)` 与 `default { fetch, scheduled }`；`scheduled` 执行 `ensureSchema` + `handleMaintenance`
- [x] `wrangler.toml`、`wrangler.selfhost.toml`、生成脚本 `selfhost-lib/bundle.mjs` 加入 `[triggers] crons = ["*/10 * * * *"]`，`deploy/wrangler.toml` 由 `pnpm selfhost:bundle` 重新生成
- [x] `MaintenanceResult` 增加 `changes`、`pairTokens` 步进与剩余；changes 裁剪条件 `created_at<30d 且 seq<=maxSeq-2000`（单步 500）；过期 pair_tokens（>24h）清理
- [x] `platform.test.ts` 覆盖 `worker.scheduled` 触发维护与返回结果；`/maintenance/run` 与 Cron 共用同一函数
- [x] `docs/adr/0026-*.md` 与 spec §5.7 Cron 行更新

## 涉及文件（预期）
`apps/worker/src/{index,maintenance,types,app}.ts`、`apps/worker/wrangler*.toml`、`scripts/selfhost-lib.mjs`、`scripts/selfhost-bundle.mjs`、`deploy/`、`docs/adr/0026-*.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：Cron 触发频率与本地 `wrangler dev --test-scheduled` 行为差异；维护每轮只做一小步，积压时需多轮消化（remaining 已返回）。

## 实际改动与偏差

完成：Worker 导出 runScheduled 与 scheduled 处理器（ensureSchema+handleMaintenance），wrangler.toml/wrangler.selfhost.toml/selfhost-bundle 加入 */10 Cron；MaintenanceResult 增加 changes/pairTokens，新增 changes 裁剪（30 天且 seq<=maxSeq-2000，单步 500）与过期配对链接清理；/maintenance/run 保留手动/测试共用同一函数。偏差：selfhost-lib 测试正则同步 /pair；deploy/ 重新生成。验证：worker platform.test.ts 覆盖 scheduled；pnpm verify 全绿。
