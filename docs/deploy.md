# 部署到自己的 Cloudflare（BYOC）

note 只有「自己的服务器」一种同步方案：不需要注册 note 账号，没有托管服务，数据只经过你自己的 Cloudflare 账号。免费套餐（Workers Free + D1）就够用：附件与备份分块存在 D1 里，**不绑定 R2、不需要绑定信用卡**，也不需要在部署页填写任何机密。

三种入口，任选其一：

| 方式 | 适合 | 命令 / 入口 |
|---|---|---|
| 一键 Deploy to Cloudflare（路线 A） | 不想碰终端 | 应用「设置 → 同步 → 用自己的服务器同步 → 部署到 Cloudflare」或下面的按钮 |
| 应用内一键部署（路线 B，桌面端） | 想用 Cloudflare API 令牌一次搞定 | 设置 → 同步 → 应用内一键部署（见下） |
| 一条命令 `pnpm selfhost` | 本机有终端、仓库已 clone | `pnpm selfhost` |
| 手动 wrangler | 想逐步控制 | 见文末「手动部署」 |

## 方式一：Deploy to Cloudflare（约 1 分钟）

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy)

- 使用独立部署仓库 [`note-deploy`](https://github.com/iamnowhere001/note-deploy)（根目录即本仓库 `deploy/` 的内容：`worker.js` + 预构建 `web/` + 迁移 + `wrangler.toml`）。Cloudflare 控制台不再接受 monorepo 子目录 URL（会提示 `Invalid repository URL.`），所以一键部署入口指向这个根目录仓库。
- 部署页**不需要填写任何参数或机密**：`wrangler.toml` 只声明 D1 数据库 `note-db`（由 Cloudflare 部署流程自动创建并替换资源 ID），不绑定 R2，因此不会要求绑定信用卡；`package.json` 只声明 Workers + D1。
- Worker 首次收到请求时会自动建表/迁移（`d1_migrations` 与 `wrangler d1 migrations apply` 共用），不依赖部署脚本执行迁移。
- 部署完成（约 40 秒）后打开分配的 `https://note.<子域>.workers.dev`：未初始化会自动跳到 `/setup`，页面只有「设置这台服务器」按钮。
- 点一下按钮：服务器生成随机 `SETUP_TOKEN` 并返回一次性连接链接（`https://…/#setup=<令牌>`，**只显示这一次，部署后 60 分钟内有效**）。点「打开 note 并预填密钥」→ 设置邮箱和密码 → 完成初始化并开始同步；其他设备把同一链接粘贴到 note（或打开同一地址）即可。
- 超过 60 分钟才来设置：`/setup` 会提示在 Cloudflare 控制台给这个 Worker 添加机密 `SETUP_TOKEN`（设置 → 变量和机密），再回签名即可。
- 如果 Cloudflare 克隆出的仓库名冲突（例如你自己的账号下已有 `note-deploy`），在配置页把仓库名改掉即可。
- `deploy/` 是构建产物目录：改了 Web / Worker / 迁移后运行 `pnpm selfhost:bundle` 重新生成并提交，再运行 `pnpm selfhost:publish` 同步到独立部署仓库 `note-deploy`。刚构建过 `apps/web/dist` 时可加 `--reuse-dist` 复用（校验 `dist/version.json` 与当前版本一致）。

## 路线 B：应用内一键部署（桌面端，Cloudflare API 令牌）

桌面端「设置 → 同步 → 用自己的服务器同步」里提供**应用内一键部署**：不用离开应用、不用终端，也能做到不绑定信用卡（只建 D1 + Worker，不建 R2）。

1. 点「创建部署令牌」打开 Cloudflare 令牌页（权限已预填：`Workers Scripts:Edit`、`D1:Edit`、`Account Settings:Read`，名称 `note-sync`），在 Cloudflare 页面点「创建令牌」并复制。
2. 回到 note 粘贴令牌，点「一键部署」。应用会直接调用 Cloudflare API：查账号 → 创建（或复用）D1 `note-db` → 上传 Worker 与静态资源 → 写入 `DB` 绑定与 `CF_VERSION_METADATA` → 开启 `*.workers.dev` → 生成随机 `SETUP_TOKEN` 并写入机密 → 返回服务器地址。
3. 部署完成后自动填入服务器地址与 `SETUP_TOKEN`，设置邮箱和密码即可完成初始化。

> Cloudflare API 不接受浏览器网页跨源调用，所以路线 B 只在桌面端提供；网页端请用路线 A（Deploy 按钮）或把桌面端部署得到的连接信息复制过去。

> 如果 Deploy 按钮在你的 Cloudflare 账号里没有自动建资源，改用方式二（`pnpm selfhost`）最稳。

## 方式二：一条命令 `pnpm selfhost`

前置：Node ≥ 24、pnpm 12，已在仓库根目录 `pnpm install`。

```bash
pnpm selfhost
```

脚本按顺序做这些事（幂等，可重复运行）：

1. 检查 Cloudflare 登录；未登录会打开浏览器执行 `wrangler login`。
2. 创建 D1 数据库 `note-db`（已存在则查回它的 id）。
3. 写入本机部署配置 `apps/worker/wrangler.selfhost.toml`（已 gitignore；只有 D1 绑定，没有 R2）。
4. 生成随机 `SETUP_TOKEN` 写入 `.env.selfhost`（权限 600，已 gitignore，**不要提交**）；已有则不覆盖。
5. 把 `SETUP_TOKEN` 写入 Worker 密钥。
6. 对远程 D1 应用迁移。
7. 构建 Web 静态资源。
8. 部署 Worker（含静态资源），把 `https://…workers.dev` 地址写入 `.env.selfhost`。

完成后打开输出里的地址，按「设置这台服务器」完成初始化（脚本已写入机密，页面会让你输入 `.env.selfhost` 里的 `SETUP_TOKEN` 生成连接链接）；也可以在「设置 → 同步 → 自己的服务器地址」填入该地址、测试并继续、输入 `SETUP_TOKEN` 创建管理员账号。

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

检查 Node/Wrangler、部署配置、`.env.selfhost` 权限、Cloudflare 登录、D1 是否存在、待应用迁移、`SETUP_TOKEN` 密钥与 `/api/v1/health`（协议版本、是否已初始化）。

### 预览计划（不联网）

```bash
pnpm selfhost --dry-run
pnpm selfhost:upgrade --dry-run
pnpm selfhost:doctor --dry-run
```

## 服务端会存什么

- D1：归一化卡片表、变更日志（同步游标）、会话/设备、备份清单；附件与每周逻辑备份按 900KB 一块存在 `blobs` 表（未绑定 R2 时自动启用，单块低于 D1 2MB 行上限）；**不存**搜索索引、标签、统计等派生数据，全部在本机计算。
- 如果手动绑定了 R2（`FILES`），附件与备份会优先用 R2，兼容已有部署。
- 密码只在本机用 Argon2id 派生 `authKey`，服务端只存 `SHA-256(authKey)`；会话 Web 走 HttpOnly Cookie，桌面端走 `Authorization: Bearer`。

## 网络与免费层提醒

- 中国大陆直连 `*.workers.dev` 可能不稳定或被重置，可绑定自己的自定义域名；实测记录见 [`reports/M5.md`](reports/M5.md)。
- Workers Free 单请求 CPU 默认 10ms 上限：本仓库默认 `LIMITS = { push: 3, pull: 50 }`，失败自动减半退避；真实账号实测表见 [`reports/M0.md`](reports/M0.md)。
- D1 免费层 5GB 存储、每天 500 万行读 / 10 万行写（约 100MB 附件上传或 25 次 4MB 备份分片）；备份为每周一次的逻辑快照，可在「设置 → 同步 → 云端备份」手动触发或删除。

## 手动部署（不使用脚本）

```bash
cd apps/worker
pnpm exec wrangler login
pnpm exec wrangler d1 create note-db        # 把返回的 database_id 填进 wrangler.toml（不要提交真实 id）
pnpm exec wrangler d1 migrations apply note-db --remote
pnpm exec wrangler secret put SETUP_TOKEN   # 可选：部署后 60 分钟内走 /setup 自动生成；过期后才需要手动写机密
pnpm --filter @note/web build               # 生成 ../web/dist 静态资源
pnpm exec wrangler deploy
```

注意不要把填了真实 `database_id` 的 `wrangler.toml` 提交回仓库；本地部署请用 `wrangler.selfhost.toml`（已 gitignore），或把改动留在工作区外。

## 常见问题

- **测试连接提示协议不一致**：服务器与客户端版本不匹配。重新运行 `pnpm selfhost:upgrade` 后刷新页面 / 更新桌面端。
- **测试连接失败**：确认地址是 `https://…workers.dev` 或自定义域名，能直接打开 `/api/v1/health`；国内网络问题尝试自定义域名。
- **忘记 SETUP_TOKEN**：它只用于首次初始化；已初始化后不需要。需要重置请见 `docs/backup.md` 或在 D1 中重置账号。
- **桌面端连不上**：先确认服务器地址已在浏览器能打开；桌面端会通过 Bearer token 跨源访问该地址，首次请求会触发 CORS 预检（Worker 已放行 Tauri origin）。