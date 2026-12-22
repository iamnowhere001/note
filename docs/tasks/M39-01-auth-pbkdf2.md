# M39-01 · 认证简化（服务端 PBKDF2，先做 CPU spike）

何时读我：改密码哈希、`/auth/setup|login|params`、`/account/password`、`DELETE /account` 或 Web 认证 API 时。上游：`docs/design/sync-friendliness-plan.md` §4.7；ADR-0025。

## 目标
把口令派生从客户端 `hash-wasm`（Argon2id）迁到服务端 WebCrypto PBKDF2-SHA256 100,000 次；API 只收邮箱与密码，移除客户端 KDF 依赖与参数校验。

## 非目标
不引入 Argon2id 服务端实现；不做托管账号迁移；Passkey 保留为可选登录。

## 验收标准（可测）
- [x] CPU spike：本地 workerd（`wrangler dev`）20 次测量 PBKDF2-SHA256 100k 中位 6ms（5–7ms）；线上 `wrangler tail` 因出网受限未采集（已删除临时探针 Worker），ADR-0025 如实记录
- [x] `apps/worker/src/password.ts`：16 字节随机盐、格式 `pbkdf2-sha256$100000$<saltB64u>$<hashB64u>`、`hashPassword/verifyPassword/isPasswordHash`；`platform.test.ts` 覆盖格式、正确/错误口令
- [x] Worker：`setupSchema{setupToken?,email,password,device,channel}`、`loginSchema{email,password,...}`、`changePasswordSchema{newPassword}`、`deleteAccountSchema{confirm:'DELETE',password}`；`/auth/params` 仅 `{needsSetup,email}`；`sessionResponse` 统一 Cookie/Bearer
- [x] Web：移除 `hash-wasm` 依赖与 `authParams.ts`；`setupAccount/loginAccount/changePassword/deleteAccount` 直传密码；`package.json` 与 lockfile 更新
- [x] 旧协议 2 账号不兼容已在 CHANGELOG/deploy/AGENT-UPGRADE 写明：升级后运行 `pnpm recovery:owner` 再 `/setup`
- [x] 文档：`docs/adr/0025-*.md`、spec §5.7 鉴权段更新

## 涉及文件（预期）
`apps/worker/src/{password,auth,setup,app}.ts`、`apps/worker/src/{platform,setup,api}.test.ts`、`apps/web/src/api/api.ts`、`apps/web/package.json`、`pnpm-lock.yaml`、`docs/adr/0025-*.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：真实 Cloudflare 免费账号 10ms CPU 是否覆盖 PBKDF2 100k 需在有外网环境 `wrangler tail` 复核；超限可按 ADR 回退客户端派生。

## 实际改动与偏差

完成：服务端 PBKDF2-SHA256 100k（16 字节盐、pbkdf2-sha256$100000$salt$hash）；/auth/setup|login 只收邮箱+密码、/auth/params 只返 needsSetup/email、改密 {newPassword}、删号 {confirm:'DELETE',password}；Web 移除 hash-wasm/authParams，直传密码并更新 lockfile。偏差：CPU spike 仅本地 workerd 20 次中位 6ms（5–7ms），真实 Cloudflare 账号 wrangler tail 因出网受限未采集（已删除临时 probe Worker），需升级时复核；旧协议 2 账号需 recovery:owner+重设 /setup。验证：platform/setup/api 等 worker 72 例与 web 单测通过；pnpm verify 全绿。
