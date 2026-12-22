# note 自部署包（Deploy to Cloudflare）

这个目录由仓库根目录的 `pnpm selfhost:bundle` 生成，并同步到独立仓库 https://github.com/iamnowhere001/note-deploy ，供 [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy) 一键部署使用：

- `worker.js`：打包后的 Worker（Hono API + 静态资源入口 + 首次请求自动建表/迁移 + `/setup` 设置页）；
- `web/`：构建好的 Web 客户端；
- `migrations/`：D1 迁移（0001–0007，含 D1 分块存储、同步协议 v3、配对链接表与索引优化）；
- `wrangler.toml`：只绑定 D1（`note-db`，资源 ID 由 Cloudflare 部署流程自动创建并替换）与每 10 分钟一次的维护 Cron；不绑定 R2，**不需要绑定信用卡**，也不需要在部署页填写任何机密；
- `package.json`：声明 Workers + D1，部署页不会要求填参数。

## 部署步骤

1. 点 [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy)，登录 Cloudflare，连接 GitHub 并点 **Deploy**（其余不用改）。
2. 部署完成（约 40 秒）后打开分配的地址 `https://note.<你的子域>.workers.dev`：未初始化会自动进入 `/setup`。
3. 在 `/setup` 单页填邮箱和密码（至少 12 位）创建第一个账号，完成后自动进入 note 并开启同步。
4. 其他设备：打开同一个地址，用邮箱和密码登录；或在已连接的设备上 设置 → 同步与设备 → 添加设备，生成一次性配对链接（10 分钟内有效、只能用一次）在新设备上粘贴或直接打开。
5. 若部署时设置过 `SETUP_TOKEN` 机密，在第 3 步的「初始化口令」里填它；忘了密码时在仓库根目录运行 `pnpm recovery:owner` 清空旧凭据后，回到 `/setup` 重新设置。

不想用 Deploy 按钮？在仓库根目录运行 `pnpm selfhost` 即可（登录、建 D1、迁移、部署一步到位，同样不需要 R2/信用卡）。
