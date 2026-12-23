# M8-00 · 部署包刷新与文档对账
何时读我：执行 M8 前置补账、核对 Deploy to Cloudflare 目录与状态文档时。上游：`docs/M8-plan.md` §3.1。

## 目标
刷新 `deploy/` 独立部署包（Worker 打包、Web 静态产物、D1 迁移含 0001–0004），核对 `deploy/migrations` 与 `apps/worker/migrations` 一致；把 README、ROADMAP 与任务卡索引更新到 M7 完成 + M6-07 补齐 + M8 拍板结果，并如实保留真实 Cloudflare 账号与真机待办。

## 非目标
不改协议与业务逻辑；不在未获批时修改 `scripts/verify/*` 守卫；不虚构真实账号部署/CPU 实测。

## 验收标准（可测）
- [ ] `pnpm selfhost:bundle` 成功；`deploy/migrations/` 与 `apps/worker/migrations/` 文件名/内容一致（0001–0004）
- [ ] `deploy/worker.js` 含 `api_tokens` / passkey 路径与 `unlock_at`；`deploy/web/version.json` 与当前构建版本一致
- [ ] `deploy/wrangler.toml` 经 `wrangler deploy --dry-run` 通过（由 bundle 脚本执行）
- [ ] README「当前进度」、ROADMAP 基线与 M6/M7/M8 状态、docs/README ADR 索引无滞后；CHANGELOG 记录
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`deploy/`、`README.md`、`docs/ROADMAP.md`、`docs/README.md`、`CHANGELOG.md`

## 实际改动与偏差

完成：运行 pnpm selfhost:bundle 重新生成 deploy/（38 个条目）：migrations 0001–0004 与源目录逐文件一致，worker.js 含 api_tokens/passkey 路由与 unlock_at，web/version.json=0.1.0 与当前构建一致，wrangler dry-run 通过；README 当前进度更新到 M7 完成 + M6-07/M8-00/M8-02 执行结果，ROADMAP 基线/现状/状态与待拍板项对账，docs/README 与任务卡索引登记 ADR-0016 及三张卡，CHANGELOG 收口。验证：cargo check 桌面壳与 pnpm verify 全绿（JS 172.2KB / CSS 14.0KB）。偏差：未修改 scripts/verify/* 守卫（部署包新鲜度检查未获批）；真实 Cloudflare 账号 CPU/D1、R2 恢复演练与 7 天网络观察仍待账号。
