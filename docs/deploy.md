# 部署到自己的 Cloudflare（BYOC）

> 何时读我：按标题定位使用本文件时（最近复核：2026-12）。

note 只有「自己的服务器」一种同步方案：不需要注册 note 账号，没有托管服务，数据只经过你自己的 Cloudflare 账号。免费套餐（Workers Free + D1）就够用：附件与备份分块存在 D1 里，**不绑定 R2、不需要绑定信用卡**，部署页也不需要填写任何机密。

三种入口，任选其一：

| 方式 | 适合 | 命令 / 入口 |
|---|---|---|
| 一键 Deploy to Cloudflare（路线 A） | 不想碰终端 | 应用「设置 → 同步 → 部署到 Cloudflare」或下面的按钮 |
| 一条命令 `pnpm selfhost`（推荐给 Agent/开发者） | 本机有终端、仓库已 clone | `pnpm selfhost`（见 [`AGENT-INSTALL.md`](AGENT-INSTALL.md)） |
| 应用内一键部署（桌面端） | 想用 Cloudflare API 令牌一次搞定 | 设置 → 同步 → 用 Cloudflare 令牌在应用内一键部署 |
| 手动 wrangler | 想逐步控制 | 见文末「手动部署」 |

## 方式一：Deploy to Cloudflare（约 1 分钟）

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy)

- 使用独立部署仓库 [`note-deploy`](https://github.com/iamnowhere001/note-deploy)（根目录即本仓库 `deploy/` 的内容：`worker.js` + 预构建 `web/` + 迁移 + `wrangler.toml`）。Cloudflare 控制台不接受 monorepo 子目录 URL（会提示 `Invalid repository URL.`），所以一键部署入口指向这个根目录仓库。
- 部署页**不需要填写任何参数或机密**：`wrangler.toml` 只声明 D1 数据库 `note-db`（由 Cloudflare 部署流程自动创建并替换资源 ID）和每 10 分钟一次的维护 Cron（`*/10 * * * *`），不绑定 R2，不会要求绑定信用卡；`package.json` 只声明 Workers + D1。
- Worker 首次收到请求时会自动建表/迁移（`d1_migrations` 与 `wrangler d1 migrations apply` 共用），不依赖部署脚本执行迁移。
- 部署完成（约 40 秒）后打开分配的 `https://note.<子域>.workers.dev`：未初始化会自动跳到 `/setup` 单页。
- 在 `/setup` 填**邮箱和密码**（至少 12 位；可选初始化口令，Deploy 按钮未设置 `SETUP_TOKEN`，留空即可）→ 第一个访问者即创建账号并登录，自动进入 note 并开启同步。对 `/setup` 的并发由 D1 条件写保护，只有一个人能成功。
- 其他设备：打开同一个地址用邮箱和密码登录；或在已连接设备打开「设置 → 同步 → 添加设备」，复制一次性配对链接（默认 10 分钟有效、只能用一次），在新设备上直接打开或在设置里粘贴即可接入，无需再输密码。
- 如果 Cloudflare 克隆出的仓库名冲突（例如你的账号下已有 `note-deploy`），在配置页把仓库名改掉即可；建议把 workers.dev 地址保密，或设置 `SETUP_TOKEN` 机密（`wrangler secret put SETUP_TOKEN`）后再初始化。
- `deploy/` 是构建产物目录：改了 Web / Worker / 迁移后运行 `pnpm selfhost:bundle` 重新生成并提交，再运行 `pnpm selfhost:publish` 同步到独立部署仓库 `note-deploy`。刚构建过 `apps/web/dist` 时可加 `--reuse-dist` 复用（校验 `dist/version.json` 与当前版本一致）。

## 路线 B：应用内一键部署（桌面端，Cloudflare API 令牌）

桌面端「设置 → 同步」里提供**应用内一键部署**：不用离开应用、不用终端，也能做到不绑定信用卡（只建 D1 + Worker，不建 R2）。

1. 点「创建部署令牌」打开 Cloudflare 令牌页（权限已预填：`Workers Scripts:Edit`、`D1:Edit`、`Account Settings:Read`，名称 `note-sync`），在 Cloudflare 页面点「创建令牌」并复制。
2. 回到 note 粘贴令牌，点「一键部署」。应用会直接调用 Cloudflare API：查账号 → 创建（或复用）D1 `note-db` → 上传 Worker 与静态资源 → 写入 `DB` 绑定与 `CF_VERSION_METADATA` → 开启 `*.workers.dev` → 生成随机 `SETUP_TOKEN` 并写入机密 → 返回服务器地址。
3. 部署完成后自动填入服务器地址与 `SETUP_TOKEN`，在设置里填邮箱和密码完成初始化即可（口令已预填，也可留空仅当未设置机密）。

> Cloudflare API 不接受浏览器网页跨源调用，所以路线 B 只在桌面端提供；网页端请用路线 A（Deploy 按钮）或把桌面端部署得到的连接信息复制过去。

> 如果 Deploy 按钮在你的 Cloudflare 账号里没有自动建资源，改用方式二（`pnpm selfhost`）最稳。

## 方式二：一条命令 `pnpm selfhost`

前置：Node ≥ 24、pnpm 12，已在仓库根目录 `pnpm install`，已登录 Cloudflare（未登录会打开浏览器执行 `wrangler login`）。Agent 执行请看 [`AGENT-INSTALL.md`](AGENT-INSTALL.md)，升级看 [`AGENT-UPGRADE.md`](AGENT-UPGRADE.md)。

```bash
pnpm selfhost
```

脚本按顺序做这些事（幂等，可重复运行）：

1. 检查 Cloudflare 登录；未登录会打开浏览器执行 `wrangler login`。
2. 创建 D1 数据库 `note-db`（已存在则查回它的 id）。
3. 写入本机部署配置 `apps/worker/wrangler.selfhost.toml`（已 gitignore；含 D1 绑定与 `*/10` 维护 Cron，没有 R2）。
4. 生成随机 `SETUP_TOKEN` 写入 `.env.selfhost`（权限 600，已 gitignore，**不要提交**）；已有则不覆盖。
5. 把 `SETUP_TOKEN` 写入 Worker 密钥。
6. 对远程 D1 应用迁移（含 `0006_sync_v3_and_pairing.sql`）。
7. 构建 Web 静态资源。
8. 部署 Worker（含静态资源与 Cron Trigger），把 `https://…workers.dev` 地址写入 `.env.selfhost`。

完成后：

- 打开输出里的地址 → `/setup` 单页填邮箱和密码创建第一个账号；若已写入 `SETUP_TOKEN`，在「初始化口令（可选）」里填入 `.env.selfhost` 的 `SETUP_TOKEN`。
- 其他设备：同一地址登录，或在已连接设备的「设置 → 同步 → 添加设备」生成一次性配对链接接入。

### 升级与回滚

```bash
pnpm selfhost:upgrade
```

- 先记录 D1 Time Travel bookmark 作为回滚点；只应用新增迁移（不改历史迁移）；重新构建并部署；任一步失败都会打印回滚命令（`wrangler d1 time-travel restore …`）。
- **从协议 2 / 客户端派生 authKey 的旧版本升级**：账号哈希格式不兼容（见 ADR-0025），升级后运行 `pnpm recovery:owner` 清空凭据，再到 `/setup` 重新设置邮箱与密码；卡片与附件不受影响。
- 升级步骤与注意点详见 [`AGENT-UPGRADE.md`](AGENT-UPGRADE.md)。

### 忘记密码 / 重置账号

```bash
pnpm recovery:owner
```

清空 D1 `account` 的密码字段，撤销全部会话、配对链接（并清空历史通行密钥表）；随后打开 `<WORKER_URL>/setup` 重新设置邮箱与密码（配置了 `SETUP_TOKEN` 时填写 `.env.selfhost` 中的值）。卡片与附件保留。

### 自检

```bash
pnpm selfhost:doctor
```

检查 Node/Wrangler、部署配置、`.env.selfhost` 权限、Cloudflare 登录、D1 是否存在、待应用迁移、`SETUP_TOKEN` 密钥与 `/api/v1/health`（协议版本、是否已初始化）。

### 预览计划（不联网）

```bash
pnpm selfhost --dry-run
pnpm selfhost:upgrade --dry-run
pnpm selfhost:doctor --dry-run
pnpm recovery:owner --dry-run
```

## 服务端会存什么

- D1：归一化卡片表、变更索引（`changes` 只存 `seq/entity/rev/created_at`，不存 payload，按 30 天且保留最近 2000 条裁剪）、`note_revisions`、会话/设备、配对链接（仅哈希）、备份清单、`setup_state` 限流计数；附件与每周逻辑备份按 900KB 一块存在 `blobs` 表（未绑定 R2 时自动启用）；**不存**搜索索引、标签、统计等派生数据，全部在本机计算。
- 密码由 Worker 用 PBKDF2-SHA256（100,000 次迭代 + 16 字节盐）哈希后存 `account`，不存明文；会话 Web 走 HttpOnly Cookie，桌面端走 `Authorization: Bearer`。D1 泄露后攻击者只能离线爆破密码，不能重放。
- 维护由 Cloudflare Cron `*/10 * * * *` 触发：物理清理回收站、裁剪旧 revision / changes、清理过期 `mutation_results`、过期配对链接与孤儿附件；`/api/v1/maintenance/run` 仅保留作手动/本地测试。

## 网络与免费层提醒

- 中国大陆直连 `*.workers.dev` 可能不稳定或被重置，可绑定自己的自定义域名；实测记录见 [`reports/M5.md`](reports/M5.md)。
- Workers Free 单请求 CPU 默认 10ms 上限：协议 v3 服务端 `LIMITS = { push: 2, pull: 30 }`（push 协议上限 50，经响应 `limits` 下发），失败自动减半退避；2026-12-26 真实免费账号实测 push(2) CPU P95 2.93ms、pull(30) P95 5.19ms、附件 PUT P95 2.52ms；登录 PBKDF2 实测 P95 27.9ms（本地 workerd 6ms 偏乐观，待 ADR-0025 评估）；实测表见 [`reports/M0.md`](reports/M0.md)。
- D1 免费层 5GB 存储、每天 500 万行读 / 10 万行写；设置页「空间」会显示已用/上限估算。备份为每周一次的逻辑快照，可在「设置 → 同步 → 云端备份」手动触发或删除。

## 手动部署（不使用脚本）

```bash
cd apps/worker
pnpm exec wrangler login
pnpm exec wrangler d1 create note-db        # 把返回的 database_id 填进 wrangler.toml（不要提交真实 id）
pnpm exec wrangler d1 migrations apply note-db --remote
pnpm exec wrangler secret put SETUP_TOKEN   # 可选：写入后 /setup 需填写该口令；不写则首个访问者可初始化
pnpm --filter @note/web build               # 生成 ../web/dist 静态资源
pnpm exec wrangler deploy                   # wrangler.toml 已含 [triggers] crons = ["*/10 * * * *"]
```

注意不要把填了真实 `database_id` 的 `wrangler.toml` 提交回仓库；本地部署请用 `wrangler.selfhost.toml`（已 gitignore），或把改动留在工作区外。部署前确认 `database_id` 是真实 UUID（不是占位值），否则拒绝部署。

## 常见问题

- **测试连接提示协议不一致**：服务器与客户端版本不匹配。重新运行 `pnpm selfhost:upgrade` 后刷新页面 / 更新桌面端；协议 3 不再兼容协议 2 客户端。
- **测试连接失败**：确认地址是 `https://…workers.dev` 或自定义域名，能直接打开 `/api/v1/health`；国内网络问题尝试自定义域名。
- **忘记密码 / 升级后登录失败**：运行 `pnpm recovery:owner`，再打开 `/setup` 重设邮箱与密码。
- **桌面端连不上**：先确认服务器地址已在浏览器能打开；桌面端会通过 Bearer token 跨源访问该地址，首次请求会触发 CORS 预检（Worker 已放行 Tauri origin）。
- **多台设备怎么接**：已连接设备 → 设置 → 同步 → 添加设备 → 复制配对链接（10 分钟、一次有效）→ 新设备打开链接或在设置里粘贴。
