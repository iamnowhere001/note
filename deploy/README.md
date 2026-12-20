# note 自部署包（Deploy to Cloudflare）

这个目录由仓库根目录的 `pnpm selfhost:bundle` 生成，并同步到独立仓库 https://github.com/iamnowhere001/note-deploy ，供 [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy) 一键部署使用：

- `worker.js`：打包后的 Worker（Hono API + 静态资源入口）；
- `web/`：构建好的 Web 客户端；
- `migrations/`：D1 迁移；
- `wrangler.toml`：D1（`note-db`）与 R2（`note-files`）绑定配置（资源 ID 由 Cloudflare 部署流程自动创建并替换）；
- `.dev.vars.example`：提示部署时填写 `SETUP_TOKEN`（首次初始化管理员账号的令牌）。

部署完成后打开分配的 Workers 地址 → 设置 → 同步 → 填写服务器地址 → 测试并继续 → 输入 `SETUP_TOKEN` 创建管理员账号。

不想用 Deploy 按钮？在仓库根目录运行 `pnpm selfhost` 即可（登录、建资源、迁移、部署一步到位）。
