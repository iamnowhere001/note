# M0-05 · wrangler 部署模板与真实免费账号 CPU 实测

> 状态（2026-12-23）：进行中，**阻塞在真实 Cloudflare 账号实测**（3 项未勾）；待用户账号执行后填 `docs/reports/M0.md` 并锁定 `LIMITS`。

何时读我：部署 Worker、做免费层 CPU/查询数实测或调整批量上限时。上游：v3.0 §5.7、§8、§9.1 M0、ADR-0001；依赖：M0-02。

## 目标
提供可直接部署的 Worker 配置模板（D1 + R2 + 静态资源 + `/api/*` 优先路由）与迁移脚本入口；在真实 Cloudflare 免费账号上实测 `push(3)`、`pull(50)`、登录、附件 PUT 的 CPU 时间与查询数，写进 M0 报告并据此锁定批量上限。

## 非目标
不提交任何真实账号资源 ID / API Token / SETUP_TOKEN；不做 `selfhost` 一键脚本的完整交互（M4）；不改协议（上限通过响应 `limits` 下发）。

## 验收标准（可测）
- [x] `apps/worker/wrangler.toml` 模板：`[assets]` 指向 `../web/dist`（SPA 回退、`run_worker_first = ["/api/*"]`）、D1 绑定 `DB`、R2 绑定 `FILES`、`migrations_dir = "migrations"`、`compatibility_flags = ["nodejs_compat"]`；占位 ID 明确标注需替换。
- [x] `apps/worker/migrations/0001_init.sql` 与 `packages/db/src/server.ts` 一致。
- [x] `wrangler deploy --dry-run` 可打包（不连真实账号）。
- [ ] 真实免费账号：`wrangler d1 create`、`wrangler r2 bucket create`、`wrangler secret put SETUP_TOKEN`、`wrangler deploy` 冒烟通过。
- [ ] 实测记录（写入 `docs/reports/M0.md`）：登录、`push(3)`、`pull(50)`、附件 PUT 的 P50/P95 CPU 与 D1 查询数；P95 < 6ms 目标，超标则降到 2/30 或 1/20 并更新 `LIMITS` + 测试。
- [ ] `pnpm verify` 全绿。

## 涉及文件（预期）
`apps/worker/wrangler.toml`、`apps/worker/migrations/0001_init.sql`、`apps/worker/package.json`、`docs/reports/M0.md`、（若调上限）`apps/worker/src/types.ts` 与相关测试。

## 估时 / 风险
≤ 1 个 Agent 工作轮 + 人工在 Cloudflare 控制台/CLI 登录；风险：免费层 CPU 采样波动、D1 远程创建需要账号权限、中国大陆网络质量。

## 实际改动与偏差
- 2026-12-19：已落地 `wrangler.toml`、迁移 SQL、`wrangler` 4.176.0 devDependency 与 `dev`/`deploy`/`db:migrate:local` 脚本；`wrangler --version` 正常。
- 真实账号部署与 CPU 实测待人工提供 Cloudflare 登录后执行；本卡状态保持「进行中」，不虚构实测数字。
- 当前仅使用本地 `--local` 迁移与 node:sqlite 测试适配器；staging 实测用 `wrangler tail` 观察 CPU 列。
