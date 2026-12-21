# note 自部署包（Deploy to Cloudflare）

这个目录由仓库根目录的 `pnpm selfhost:bundle` 生成，并同步到独立仓库 https://github.com/iamnowhere001/note-deploy ，供 [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy) 一键部署使用：

- `worker.js`：打包后的 Worker（Hono API + 静态资源入口 + 首次请求自动建表/迁移 + `/setup` 设置页）；
- `web/`：构建好的 Web 客户端；
- `migrations/`：D1 迁移（0001–0005，含 D1 分块存储与设置状态）；
- `wrangler.toml`：只绑定 D1（`note-db`，资源 ID 由 Cloudflare 部署流程自动创建并替换）与部署时间绑定；不绑定 R2，**不需要绑定信用卡**，也不需要在部署页填写任何机密；
- `package.json`：声明 Workers + D1，部署页不会要求填参数。

## 部署步骤

1. 点 [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy)，登录 Cloudflare，连接 GitHub 并点 **Deploy**（其余不用改）。
2. 部署完成（约 40 秒）后打开分配的地址 `https://note.<你的子域>.workers.dev`：未初始化会自动进入 `/setup`。
3. 点 **设置这台服务器**：服务器生成随机密钥并显示连接链接（只显示这一次，**部署后 60 分钟内有效**）。
4. 点 **打开 note 并预填密钥** → 设置邮箱和密码 → 完成初始化，这台设备开始同步。
5. 其他设备：打开同一个地址，或把连接链接粘贴到另一台设备的 note「设置 → 同步」里。
6. 超过 60 分钟才来设置：按页面提示在 Cloudflare 控制台给 Worker 添加机密 `SETUP_TOKEN`，再回签名。

不想用 Deploy 按钮？在仓库根目录运行 `pnpm selfhost` 即可（登录、建 D1、迁移、部署一步到位，同样不需要 R2/信用卡）。
