# M36-01 · 服务端单页初始化 + 部署/Agent 文档

何时读我：改 `/setup` 页面、首次初始化、`/` 跳转或 `docs/deploy.md` / `AGENT-*.md` 时。上游：`docs/design/sync-friendliness-plan.md` §4.1–4.2、§5.3、§7；依赖：M39-01（PBKDF2）。

## 目标
删除 60 分钟 setup 窗口与 `/api/v1/setup/*` 两步流程：未初始化访问 `/` 跳 `/setup` 单页，填邮箱 + 密码（+ 可选初始化口令）即创建账号并登录；同步产出面向用户与 Agent 的部署/升级文档和 `recovery:owner` 脚本。

## 非目标
不保留旧 `/#setup=` 链接兼容（旧部署需重置）；不引入邮件验证；不自动创建 D1（仍由 selfhost/deploy 完成）。

## 验收标准（可测）
- [x] `/setup` 单页表单（邮箱 + 密码 ≥ 12 + 可选初始化口令）；无 `SETUP_TOKEN` 时开放给首个访问者，有条件写防并发；有则常量时间校验；成功建会话跳 `/app`
- [x] 删除 `/api/v1/setup/status` 与 `/api/v1/setup/claim`；`/` 按 `needsSetup` 跳 `/setup` 或 `/app`；`/api/v1/auth/params` 仅返回 `{needsSetup,email}`
- [x] `recovery:owner` 清空密码字段并撤销 sessions/pair_tokens/passkeys 后可重新 `/setup`；`setup.test.ts` 覆盖
- [x] `scripts/selfhost-bundle.mjs` 文案与 `deploy/` 重建（含 `*/10` Cron、迁移 0001–0006、不再提 60 分钟窗口）；`wrangler*.toml` 注释更新
- [x] 新增 `docs/AGENT-INSTALL.md`、`docs/AGENT-UPGRADE.md`，重写 `docs/deploy.md`（Deploy 按钮/selfhost/应用内部署/升级回滚/忘记密码/自检）；在 `docs/README.md` 登记
- [x] `scripts/recovery-owner.mjs` + 根 `package.json` `recovery:owner`（支持 `--config/--db/--local/--dry-run`）

## 涉及文件（预期）
`apps/worker/src/{setup,setup-page,pages,app,index}.ts`、`scripts/{selfhost.mjs,selfhost-bundle.mjs,selfhost-lib.mjs,recovery-owner.mjs}`、`apps/worker/wrangler*.toml`、`deploy/`、`docs/{deploy.md,AGENT-INSTALL.md,AGENT-UPGRADE.md,adr/0024-*.md}`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：Cloudflare Deploy 按钮部署的 Worker 没有 `SETUP_TOKEN`，首个访问者可直接初始化——文档已说明建议保密地址或改用 selfhost/手动机密。

## 实际改动与偏差

完成：单页 /setup（邮箱+密码≥12+可选初始化口令；无 SETUP_TOKEN 开放首个访问者、有条件写防并发；有则常量时间校验），删除 /api/v1/setup/status|claim 与 60 分钟窗口；新增 scripts/recovery-owner.mjs 与 recovery:owner；selfhost 文案与 deploy/ 重建（0001–0006、*/10 Cron）；重写 deploy.md 并新增 AGENT-INSTALL/AGENT-UPGRADE。偏差：旧 /#setup= 链接不兼容，旧部署需 recovery:owner 后重设。验证：worker setup/platform 测试、selfhost-lib 6 例通过；pnpm verify 全绿。
