# M5-03 · 自部署体验（BYOC · 自己的服务器）
何时读我：实现/评审此卡时。上游：`ROADMAP.md` §4、v3.0 §5.10；依赖：M0-05、M5-02；用户已选定「自己的服务器（部署到自己的 Cloudflare）」方案（参考 Quiet 同步页思路）。

## 目标
把「自己的服务器」变成一条命令 + 应用内向导：`pnpm selfhost`（登录 → 建 D1/R2 → 迁移 → 随机 SETUP_TOKEN → 构建 → 部署 → 写 `.env.selfhost` 与 `wrangler.selfhost.toml` 并输出连接信息）、`selfhost:upgrade`（记录回滚点 → 增量迁移 → 重新部署，失败给回滚命令）、`selfhost:doctor`（检查登录/配置/资源/迁移/协议健康）；设置 → 同步改为「云同步 + 自己的服务器」向导（部署到 Cloudflare / 已有服务器？连接它 / 测试连接）；README 更新到仓库现状；提供 Deploy to Cloudflare 可用的独立部署目录与文档。

## 非目标
- 不做 Quiet 式托管「官方账号」服务；本产品只有 BYOC。
- 不做新视图（只改设置 → 同步分区）。

## 验收标准（可测）
- [x] `pnpm selfhost` / `selfhost:upgrade` / `selfhost:doctor` 支持 `--dry-run` 并输出可核对的计划；纯函数（配置渲染、输出解析、幂等判定、doctor 汇总）有单测；命令在 `pnpm verify` 外可独立运行（不触网也能 dry-run）。
- [x] 脚本幂等：已有 D1/R2/配置时不重复创建、不覆盖已有 SETUP_TOKEN；`wrangler.selfhost.toml` 与 `.env.selfhost` 已 gitignore、`.env.selfhost` 权限 600。
- [x] 设置 → 同步：云同步说明 + Beta 提醒；「用你自己的服务器同步」卡片含「部署到 Cloudflare」（外链 `deploy.workers.cloudflare.com/?url=...`，并在应用内给出 `pnpm selfhost` 命令与复制）、「已经有服务器？连接它」展开地址表单 + 测试连接（health 协议校验）+ 登录/初始化。
- [x] README 更新：当前进度、自部署三种入口（Deploy 按钮 / `pnpm selfhost` / 手动 wrangler）、桌面端远程同步、发布与签名策略链接。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`scripts/selfhost.mjs`、`scripts/selfhost-lib.mjs`（纯函数）、`scripts/selfhost-bundle.mjs`、`package.json`、`apps/web/src/components/SettingsSync.tsx`、`settingsCopy.ts`、`api.ts`、`desktopToken.ts`、`docs/deploy.md`、`README.md`。

## 估时 / 风险
1 个 Agent 工作轮；风险：真实 Cloudflare 账号交互路径（OAuth、资源创建输出格式）无法在本机验证，脚本对输出解析要宽容并用 `--dry-run` 与单测兜底。

## 实际改动与偏差




偏差：真实 Cloudflare 账号下的 OAuth/资源创建/Deploy 按钮流程未在本机执行，仅以 --dry-run、wrangler deploy --dry-run 与纯函数单测覆盖；`deploy/` 为提交入仓库的生成产物（改 Web/Worker/迁移后需 `pnpm selfhost:bundle` 刷新）。
新增 selfhost/selfhost:upgrade/selfhost:doctor（含 --dry-run 与纯函数单测）、selfhost:bundle 生成 deploy/ 独立部署包支持 Deploy to Cloudflare；设置→同步改为「云同步 Beta + 用自己的服务器同步」向导（部署按钮、复制命令、已有服务器连接、health 协议校验）；docs/deploy.md 与 README 更新到现状

后续（用户补充截图）：连接成功后的「存好连接信息 / 备一份恢复文件（可选）/ 服务器状态」卡片已合入本卡——ConnectedSync 展示服务器地址（复制地址、存成 note-connection.txt，只含地址/邮箱/协议不含密码）、可关闭的导出备份提醒（localStorage 记忆）、服务器状态（健康检查版本 · D1+R2 免费层）。
补充连接后的后续流程（参考用户截图）：连接信息（复制地址/存成文件）、可选恢复文件提醒、服务器状态卡片
