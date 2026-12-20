# 部署到自己的 Cloudflare（BYOC）

note 只有「自己的服务器」一种同步方案：不需要注册 note 账号，没有托管服务，数据只经过你自己的 Cloudflare 账号。免费套餐（Workers Free + D1 + R2）就够用。

三种入口，任选其一：

| 方式 | 适合 | 命令 / 入口 |
|---|---|---|
| 一键 Deploy to Cloudflare | 不想碰终端 | 应用「设置 → 同步 → 用自己的服务器同步 → 部署到 Cloudflare」或下面的按钮 |
| 一条命令 `pnpm selfhost` | 本机有终端、仓库已 clone | `pnpm selfhost` |
| 手动 wrangler | 想逐步控制 | 见文末「手动部署」 |

## 方式一：Deploy to Cloudflare（约 1 分钟）

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy)

- 使用独立部署仓库 [`note-deploy`](https://github.com/iamnowhere001/note-deploy)（根目录即本仓库 `deploy/` 的内容：`worker.js` + 预构建 `web/` + 迁移 + `wrangler.toml`）。Cloudflare 控制台不再接受 monorepo 子目录 URL（会提示 `Invalid repository URL.`），所以一键部署入口指向这个根目录仓库。
- 流程会提示你填写 `SETUP_TOKEN`（首次初始化管理员账号的令牌，自己生成一串随机值，例如 `openssl rand -hex 24` 的输出），并自动创建/绑定 D1（`note-db`）与 R2（`note-files`）。如果 Cloudflare 克隆出的仓库名冲突（例如你自己的账号下已有 `note-deploy`），在配置页把仓库名改掉即可。
- 部署完成后打开分配的 `https://note.<子域>.workers.dev` → 设置 → 同步 → 填写服务器地址 → 测试并继续 → 输入 `SETUP_TOKEN` 创建管理员账号。
- `deploy/` 是构建产物目录：改了 Web / Worker / 迁移后运行 `pnpm selfhost:bundle` 重新生成并提交，再运行 `pnpm selfhost:publish` 同步到独立部署仓库 `note-deploy`。刚构建过 `apps/web/dist` 时可加 `--reuse-dist` 复用（校验 `dist/version.json` 与当前版本一致）。

> 如果 Deploy 按钮在你的 Cloudflare 账号里没有自动建资源，改用方式二（`pnpm selfhost`）最稳。

## 方式二：一条命令 `pnpm selfhost`

前置：Node ≥ 24、pnpm 12，已在仓库根目录 `pnpm install`。

```bash
pnpm selfhost
```

脚本按顺序做这些事（幂等，可重复运行）：

1. 检查 Cloudflare 登录；未登录会打开浏览器执行 `wrangler login`。
2. 创建 D1 数据库 `note-db`（已存在则查回它的 id）。
3. 创建 R2 存储桶 `note-files`（已存在视为成功）。
4. 写入本机部署配置 `apps/worker/wrangler.selfhost.toml`（已 gitignore）。
5. 生成随机 `SETUP_TOKEN` 写入 `.env.selfhost`（权限 600，已 gitignore，**不要提交**）；已有则不覆盖。
6. 把 `SETUP_TOKEN` 写入 Worker 密钥。
7. 对远程 D1 应用迁移。
8. 构建 Web 静态资源。
9. 部署 Worker（含静态资源），把 `https://…workers.dev` 地址写入 `.env.selfhost`。

完成后打开输出里的地址，在「设置 → 同步 → 自己的服务器地址」填入该地址 → 「测试并继续」→ 用 `.env.selfhost` 里的 `SETUP_TOKEN` 初始化管理员账号与密码。

### 升级与回滚

```bash
pnpm selfhost:upgrade
```

- 先记录 D1 Time Travel bookmark 作为回滚点；
- 只应用新增迁移（不改历史迁移）；
- 重新构建并部署；
- 任一步失败都会打印回滚命令（`wrangler d1 time-travel restore …`；未取到 bookmark 时提示用导出备份恢复）。

### 自检

```bash
pnpm selfhost:doctor
```

检查 Node/Wrangler、部署配置、`.env.selfhost` 权限、Cloudflare 登录、D1/R2 是否存在、待应用迁移、`SETUP_TOKEN` 密钥与 `/api/v1/health`（协议版本、是否已初始化）。

### 预览计划（不联网）

```bash
pnpm selfhost --dry-run
pnpm selfhost:upgrade --dry-run
pnpm selfhost:doctor --dry-run
```

## 服务端会存什么

- D1：归一化卡片表、变更日志（同步游标）、会话/设备、备份清单；**不存**搜索索引、标签、统计等派生数据，全部在本机计算。
- R2：附件图片与每周逻辑备份。
- 密码只在本机用 Argon2id 派生 `authKey`，服务端只存 `SHA-256(authKey)`；会话 Web 走 HttpOnly Cookie，桌面端走 `Authorization: Bearer`。

## 网络与免费层提醒

- 中国大陆直连 `*.workers.dev` 可能不稳定或被重置，可绑定自己的自定义域名；实测记录见 [`reports/M5.md`](reports/M5.md)。
- Workers Free 单请求 CPU 默认 10ms 上限：本仓库默认 `LIMITS = { push: 3, pull: 50 }`，失败自动减半退避；真实账号实测表见 [`reports/M0.md`](reports/M0.md)。
- R2 免费层 10GB 存储；备份为每周一次的逻辑快照，可在「设置 → 同步 → 云端备份」手动触发或删除。

## 手动部署（不使用脚本）

```bash
cd apps/worker
pnpm exec wrangler login
pnpm exec wrangler d1 create note-db        # 把返回的 database_id 填进 wrangler.toml（不要提交真实 id）
pnpm exec wrangler r2 bucket create note-files
pnpm exec wrangler d1 migrations apply note-db --remote
pnpm exec wrangler secret put SETUP_TOKEN   # 首次初始化令牌，自己生成一串随机值
pnpm --filter @note/web build               # 生成 ../web/dist 静态资源
pnpm exec wrangler deploy
```

注意不要把填了真实 `database_id` 的 `wrangler.toml` 提交回仓库；本地部署请用 `wrangler.selfhost.toml`（已 gitignore），或把改动留在工作区外。

## 常见问题

- **测试连接提示协议不一致**：服务器与客户端版本不匹配。重新运行 `pnpm selfhost:upgrade` 后刷新页面 / 更新桌面端。
- **测试连接失败**：确认地址是 `https://…workers.dev` 或自定义域名，能直接打开 `/api/v1/health`；国内网络问题尝试自定义域名。
- **忘记 SETUP_TOKEN**：它只用于首次初始化；已初始化后不需要。需要重置请见 `docs/backup.md` 或在 D1 中重置账号。
- **桌面端连不上**：先确认服务器地址已在浏览器能打开；桌面端会通过 Bearer token 跨源访问该地址，首次请求会触发 CORS 预检（Worker 已放行 Tauri origin）。