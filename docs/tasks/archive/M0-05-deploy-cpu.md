# M0-05 · wrangler 部署模板与真实免费账号 CPU 实测

> 状态（2026-12-26）：已完成；真实账号部署冒烟与 CPU/D1 实测写入 `docs/reports/M0.md`，`LIMITS` 锁定 `{ push: 2, pull: 30 }`；登录 CPU 超 6ms / ADR-0025 回退阈值已在报告与 ADR 标注待决策。

何时读我：部署 Worker、做免费层 CPU/查询数实测或调整批量上限时。上游：v3.0 §5.7、§8、§9.1 M0、ADR-0001；依赖：M0-02。

## 目标
提供可直接部署的 Worker 配置模板（D1 + R2 + 静态资源 + `/api/*` 优先路由）与迁移脚本入口；在真实 Cloudflare 免费账号上实测 `push(3)`、`pull(50)`、登录、附件 PUT 的 CPU 时间与查询数，写进 M0 报告并据此锁定批量上限。

## 非目标
不提交任何真实账号资源 ID / API Token / SETUP_TOKEN；不做 `selfhost` 一键脚本的完整交互（M4）；不改协议（上限通过响应 `limits` 下发）。

## 验收标准（可测）
- [x] `apps/worker/wrangler.toml` 模板：`[assets]` 指向 `../web/dist`（SPA 回退、`run_worker_first = ["/api/*"]`）、D1 绑定 `DB`、R2 绑定 `FILES`、`migrations_dir = "migrations"`、`compatibility_flags = ["nodejs_compat"]`；占位 ID 明确标注需替换。
- [x] `apps/worker/migrations/0001_init.sql` 与 `packages/db/src/server.ts` 一致。
- [x] `wrangler deploy --dry-run` 可打包（不连真实账号）。
- [x] 真实免费账号：`wrangler d1 create`、`wrangler secret put SETUP_TOKEN`、`wrangler deploy` 冒烟通过（现模板已改为 D1 分块存储，无 R2 绑定）；线上 `/api/v1/health`、`/`、`/setup`、`/api/v1/auth/params` 200/302 冒烟通过。
- [x] 实测记录（写入 `docs/reports/M0.md`）：登录、`push(3)`、`pull(50)`、附件 PUT 的 P50/P95 CPU 与 D1 行读写；`push(20)` P95 9.26ms 超 6ms 目标，按本卡降档到 2/30 并更新 `LIMITS` + 测试（`push(2)` P95 2.93ms、`pull(30)` P95 5.19ms 已复核；登录 P95 27.91ms 超目标与 ADR-0025 10ms 回退阈值另见报告）。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`apps/worker/wrangler.toml`、`apps/worker/migrations/0001_init.sql`、`apps/worker/package.json`、`docs/reports/M0.md`、（若调上限）`apps/worker/src/types.ts` 与相关测试。

## 估时 / 风险
≤ 1 个 Agent 工作轮 + 人工在 Cloudflare 控制台/CLI 登录；风险：免费层 CPU 采样波动、D1 远程创建需要账号权限、中国大陆网络质量。

## 实际改动与偏差


- 2026-12-19：已落地 `wrangler.toml`、迁移 SQL、`wrangler` 4.176.0 devDependency 与 `dev`/`deploy`/`db:migrate:local` 脚本；`wrangler --version` 正常。
- 真实账号部署与 CPU 实测此前待人工提供 Cloudflare 登录后执行（2026-12-26 已完成，见下）。
- 当前仅使用本地 `--local` 迁移与 node:sqlite 测试适配器；staging 实测用 `wrangler tail` 观察 CPU 列。
- 2026-12-26：真实免费账号部署完成且在线（`https://note.quiet-b42a0e04.workers.dev`，D1 `note-db`，无 R2；`wrangler migrations list` 9 条全部应用、`SETUP_TOKEN` 已配置）。本机网络直连 `workers.dev` 被 DNS 污染、`wrangler tail` 的 `wss://tail.developers.workers.dev` 被代理 504 拒绝，改用同账号临时 staging Worker + 临时 D1 + 每分钟 Cron 采样器经 Service Binding 发请求，从 Cloudflare GraphQL Analytics（`workersInvocationsAdaptive` / `d1AnalyticsAdaptiveGroups`）取每类 25 样本 CPU P50/P95/P99 与 D1 行读写；测完已删除临时 Worker/D1 且临时配置未入库。`LIMITS` 由 20/50 降档为 2/30（`apps/worker/src/types.ts`），同步更新 `api.test.ts`、`sync.test.ts`、`limits.test.ts` 与 `docs/reports/M0.md`、`docs/deploy.md`、`docs/ROADMAP.md`、`docs/README.md`、`docs/adr/0025-server-side-pbkdf2.md`。偏差：登录路径 P50 19.03ms / P95 27.91ms 超出 6ms 目标且触发 ADR-0025 的 10ms 回退条件，但改鉴权语义需另立 ADR 决策（本卡不改协议）。
2026-12-26 收尾：真实免费账号部署/冒烟通过，四类请求各 25 样本 CPU 与 D1 行读写写入 docs/reports/M0.md §3；push(20) P95 9.26ms 超 6ms → LIMITS 锁定 2/30 并更新 worker 单测/部署文档；登录 P95 27.91ms 超 6ms 且触发 ADR-0025 10ms 回退条件（涉及协议/密钥语义，另立 ADR，本卡不改协议）。
