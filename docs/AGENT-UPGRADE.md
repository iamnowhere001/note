> 何时读我：让 Agent 把已部署的 note 服务器从旧版本升级到当前版本（含协议 v3）时；按步骤执行并核对健康检查与回滚点。（最近复核：2026-12）

# Agent 升级指南

目标：在不改历史迁移的前提下升级 Worker / Web / D1 到当前仓库版本，确认健康检查返回当前协议版本，并保留可回滚的 D1 Time Travel bookmark。

## 预检

```bash
git pull
node -v && pnpm -v
pnpm install --frozen-lockfile
pnpm verify                   # 先在本地跑质量门（guards/单测/集成/契约/构建/预算）
pnpm selfhost:doctor          # 升级前体检：登录、配置、迁移列表、健康检查
```

- 确认 `apps/worker/wrangler.selfhost.toml` 的 `database_id` 是真实 UUID（非占位值），否则中止。
- 不修改 `apps/worker/migrations/0001…` 历史迁移；只允许新增迁移（本次为 `0006_sync_v3_and_pairing.sql`）。

## 升级步骤

```bash
pnpm selfhost:upgrade         # 记录 D1 bookmark → 应用新迁移 → 重建 Web → 部署 Worker
```

记录输出里的回滚命令与 bookmark；随后验证：

```bash
curl -fsS "$(grep '^WORKER_URL=' .env.selfhost | cut -d= -f2-)/api/v1/health"
# 期望 protocol=3、minProtocol=3、runtime="worker+d1"
pnpm selfhost:doctor
```

## 协议 v3 升级特别注意（0.1.x → 当前版本）

- **旧账号不兼容**：协议 2 的账号存的是客户端派生 `authKey` 的 SHA-256，v3 改为服务端 PBKDF2 校验密码。升级后如登录失败属于预期：
  ```bash
  pnpm recovery:owner       # 清空密码哈希，撤销全部会话 / 配对链接，并清空历史通行密钥表
  ```
  然后请用户打开 `<WORKER_URL>/setup` 重新填写邮箱和密码（配置了 `SETUP_TOKEN` 时填写 `.env.selfhost` 里的口令）。已有卡片/附件/历史数据不受影响。
- 迁移 0006 重建 `changes` 表（去 payload），旧同步游标失效；客户端升级到协议 3 后会自动改为快照首同步。
- 旧客户端（协议 < 3）会收到 `426`，需要同步升级 Web / 桌面端。
- 维护改为 Cloudflare Cron（`*/10 * * * *`），升级后无需再手动调用 `/api/v1/maintenance/run`。

## 回滚

1. D1：使用 `pnpm selfhost:upgrade` 输出的 bookmark 执行 `wrangler d1 time-travel restore note-db --bookmark <bookmark> --remote --config wrangler.selfhost.toml`（在 `apps/worker` 下）。
2. Worker / Web：切回上一个 tag 后重新 `pnpm selfhost`（或 `wrangler rollback`）。
3. 回滚后提醒用户旧客户端需匹配旧协议版本。

## 升级后报告

- 旧版本 → 新版本号、protocol 3 校验结果、应用到的迁移（应含 `0006_sync_v3_and_pairing.sql`）。
- 是否执行了 `recovery:owner` 与是否需要用户在 `/setup` 重设密码。
- 回滚 bookmark 与命令（如升级脚本已打印，可复述给用户）。
