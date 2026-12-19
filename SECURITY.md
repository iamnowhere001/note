# 安全策略

## 报告漏洞

请不要在公开 Issue 里披露可利用细节。请通过 GitHub 的 Security Advisories（私密报告）联系维护者，或在仓库主页找到维护者联系方式私下报告。报告请包含：受影响版本/提交、复现步骤、影响范围与你的环境。我们会在确认后尽快给出修复与致谢（如你愿意）。

## 安全模型与边界（请先读）

- **BYOC 单账号单实例**：每个人部署自己的 Cloudflare Worker + D1 + R2，数据只存在你自己的账号里；服务端没有多租户 `user_id`，也不提供跨账号访问。
- **口令加固不是 PAKE**：客户端在本地用 Argon2id 派生 `authKey`，服务器只保存其哈希；登录时仍会把派生值发送给服务器（受 HTTPS 保护）。服务器（或拥有 Worker 代码/环境的人）可以离线对 `authKey` 做猜测，因此请使用强密码，并保护好你的 Cloudflare 账号与 `SETUP_TOKEN`。
- **会话**：Web 端使用 HttpOnly Cookie 会话（SameSite=Lax，90 天滑动过期）；桌面端使用 Bearer token；设备可在设置页撤销。撤销后对应会话立即失效。
- **传输**：生产环境必须走 HTTPS（Cloudflare 提供）；本地开发用 HTTP。
- **搜索与内容**：搜索、标签、备份打包只在客户端进行，服务端不存 `search_text`、标签表或 FTS 索引。
- **附件**：只接受白名单类型与大小限制，校验 `X-Content-SHA256`；附件经 `/api/v1/files/*` 鉴权读取。
- **备份**：每周逻辑备份分片上传到用户自己的 R2，保留 12 份；备份内容是明文 JSON（依赖 Cloudflare 账号与 R2 的访问控制保护）。
- **密钥管理**：`SETUP_TOKEN` 只能通过 `wrangler secret put SETUP_TOKEN` 注入；仓库内不提交任何真实账号资源 ID、Token 或 `.env`（`.gitignore` 已覆盖）。

## 依赖与供应链

- lockfile 锁定精确版本，安装时执行供应链策略校验；
- 新增运行时依赖需在 PR 说明体积与 CPU 影响；
- 发现依赖漏洞请按上述私密渠道报告，我们会评估升级或缓解方案。
