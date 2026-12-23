# M5-01 · 真机实测冲刺
何时读我：实现/评审此卡时。上游：`ROADMAP.md` §4、v3.0 §5.7 / §5.10；依赖：M0-05、M5-03。

## 目标
在真实 Cloudflare 免费账号上完成部署、CPU/D1 实测、R2 恢复演练与 7 天国内网络记录，并据此锁定 `LIMITS`。本机可完成的部分先做：用测试/本地 wrangler 统计登录 / `push(3)` / `pull(50)` / 附件 PUT 的 D1 查询数、`wrangler deploy --dry-run` 校验部署包；需要账号与 7 天观察的部分写成可逐条执行的清单与记录表，如实标「待账号/待观察」。

## 非目标
- 不虚构真实账号 CPU 数字；不把本地模拟值冒充实测值。
- 不改 `LIMITS` 默认值，除非实测证据表明 P95 ≥ 6ms（需在报告中给证据）。

## 验收标准（可测）
- [x] `scripts/measure-limits.mjs`（或 Worker 测试）输出四类请求的 D1 查询数（次数/批次数）并可重复运行；本地 `wrangler deploy --dry-run` 通过。
- [x] `docs/reports/M0.md` 更新：本地可复现项、真实账号待填表（含执行命令与填表口径）、结论保持 `LIMITS = 3/50` 直到有真实数据。
- [x] `docs/reports/M5.md` 记录 7 天国内网络记录表模板与每日观察项。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`scripts/measure-limits.mjs`、`apps/worker/src/measure.test.ts`（或复用 harness）、`docs/reports/M0.md`、`docs/reports/M5.md`。

## 估时 / 风险
本地部分 0.5 个 Agent 工作轮；真实账号与 7 天观察需用户参与，阻塞时在卡尾注写明。

## 实际改动与偏差

新增 apps/worker/src/limits.test.ts 与 scripts/measure-limits.mjs（登录 3 语句、push(3) 22 语句/3 batch、pull(50) 4 语句、附件 PUT 5 语句）及 wrangler deploy --dry-run 通过；更新 docs/reports/M0.md 待填表与执行口径，7 天国内网络表见 docs/reports/M5.md；真实 Cloudflare 账号 CPU/恢复演练与 7 天观察待账号，LIMITS 暂保持 3/50
