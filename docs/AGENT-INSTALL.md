> 何时读我：让 Agent 替你从零部署一台自己的 note 服务器（Cloudflare Workers + D1，免费层）时；按步骤执行并把结果报告给用户。（最近复核：2026-12）

# Agent 部署指南（首次安装）

目标：在用户自己的 Cloudflare 账号上部署 note Worker + D1，返回可访问的 `https://…workers.dev` 地址，并确认 `/api/v1/health` 返回 `protocol: 3`。

## 前置与红线

- 仓库根目录运行；Node ≥ 24、pnpm 12 可用；已 `pnpm install`。
- Cloudflare 账号已登录（`wrangler whoami`），或环境中已有具备 Workers Scripts:Edit / D1:Edit / Account Settings:Read 的 `CLOUDFLARE_API_TOKEN`。
- 不要打印、回显或提交 `.env.selfhost` 与 `SETUP_TOKEN`；不要把真实 `database_id` 写进仓库的 `apps/worker/wrangler.toml`。
- **部署预检（必须）**：如果使用已有 `apps/worker/wrangler.selfhost.toml`，先确认其中 `database_id` 是真实 UUID 且不是 `00000000-0000-0000-0000-000000000000` / `REPLACE_…`；缺失或占位值直接中止并报告用户，不要部署。

## 步骤（可直接执行的命令）

```bash
# 1) 环境与依赖
node -v                       # 需 >= 24
pnpm -v
pnpm install --frozen-lockfile

# 2) Cloudflare 登录检查（未登录时请用户在本机执行一次 pnpm --filter @note/worker exec wrangler login）
pnpm --filter @note/worker exec wrangler whoami

# 3) 预检（若已存在 selfhost 配置）
grep -E 'database_id|database_name' apps/worker/wrangler.selfhost.toml 2>/dev/null || true

# 4) 一条命令部署：检查登录 → 创建/复用 D1 note-db → 写 wrangler.selfhost.toml 与 .env.selfhost(600)
#    → 写入 SETUP_TOKEN 机密 → 应用全部迁移 → 构建 Web → 部署 Worker（含 */10 维护 Cron）
pnpm selfhost

# 5) 验证（把 <URL> 换成脚本输出 / .env.selfhost 里的 WORKER_URL）
curl -fsS <URL>/api/v1/health
```

期望 `health` 返回 JSON 至少包含：`"protocol":3`、`"minProtocol":3`、`"runtime":"worker+d1"`、`"needsSetup":true`。

可选的部署后自检：

```bash
pnpm selfhost:doctor
pnpm test:selfhost
```

## 初始化账号（交给用户在浏览器完成）

1. 打开 `<URL>/setup`（未初始化时访问 `<URL>/` 会自动跳转）。
2. 填写邮箱、密码（≥ 12 位）和可选「初始化口令」。
   - `pnpm selfhost` 与桌面端一键部署会写入 `SETUP_TOKEN` 机密：口令在 `.env.selfhost` 的 `SETUP_TOKEN`（权限 600）。告诉用户去该文件复制，不要在对话里粘贴。
   - 若用 Deploy to Cloudflare 按钮且未设置机密：首个访问者可直接创建账号（无需口令）；注意 workers.dev 地址不要外泄。
3. 提交后自动登录并开启同步；再次请求 `<URL>/api/v1/health` 应返回 `"needsSetup":false`。

## 报告格式（给用户）

- 服务器地址：`<URL>`
- D1：`note-db`（可附 database_id）
- 是否已写入 `SETUP_TOKEN`（只说明「在 .env.selfhost」，不贴值）
- `health` 验证结果（protocol / runtime / needsSetup）
- 下一步：打开 `<URL>/setup` 完成邮箱与密码设置

## 常见失败

- `wrangler whoami` 未登录：请用户在本机执行 `pnpm --filter @note/worker exec wrangler login` 后重跑 `pnpm selfhost`。
- 没装依赖 / 找不到 wrangler：先 `pnpm install`。
- Node < 24：脚本仍可能运行，但请先升级 Node（仓库 `engines` 要求 ≥ 24）。
- `wrangler d1 create` 权限错误：确认 Cloudflare 令牌含 D1:Edit 与 Workers Scripts:Edit。
- 国内访问 `workers.dev` 不稳定：建议在 Cloudflare 绑定自定义域名后重跑 `pnpm selfhost:doctor`。
