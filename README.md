# note

本地优先、单账号、BYOC 的卡片笔记：数据先写在本机，离线也能完整记录、搜索与回顾；需要多设备时，部署到**你自己的 Cloudflare 免费账号**（Worker + D1 + R2，不需要 Workers Paid）。

- 暖金琥珀配色的极简时间线：写下 → `⌘Enter` 记下，其余交给时间。
- 搜索、标签、每日回顾、随机漫步、热力图统计全部在本地完成；服务端不保存任何派生数据。
- 多设备同步：显式 CAS + 冲突副本，任何编辑都不会被静默覆盖；Web 用 sqlite-wasm OPFS，桌面端（Tauri）用本机 SQLite，按服务器地址分库、可切换本地模式。
- 导出 / 导入 JSON 与备份还原，数据永远属于你。

> 当前进度：**M6 / M7 已完成，M8 按拍板执行中（年度纸书不做；补齐 M6-07 版本历史与那年今日；已落地 M8-00 部署包刷新与 M8-02 时间胶囊 / 协议 V2）**。M0–M7 已完成：核心与同步引擎、D1/R2 Worker、Web + 桌面端远程同步、BYOC 自部署脚本与向导（`docs/deploy.md`）、macOS release dmg 与版本贯通（`docs/release.md`）、Playwright E2E / axe / 视觉快照 / 基准、跨浏览器与配额提示、flomo 导入、搜索记忆与拼音、主题视图、每周回顾、冲突处理台、卡片联想、回顾节律、个人 API Token、Passkey、菜单栏回顾态、语音便签，以及 2026-12-20 补齐的版本历史界面与「那年今日」。时间胶囊按本地日期封存、协议升至 V2（旧客户端 426）；一键自部署包已刷新到 0001–0004 迁移。仍待你的 Cloudflare 账号与 7 天真实使用：真实免费层 CPU/D1 实测、R2 恢复演练与国内网络观察表（见 [`docs/reports/M5.md`](docs/reports/M5.md) 与 [`docs/reports/M0.md`](docs/reports/M0.md)）。M8 审慎评估见 [`docs/M8-plan.md`](docs/M8-plan.md)，任务卡与状态见 [`docs/tasks/README.md`](docs/tasks/README.md) 与 [`docs/ROADMAP.md`](docs/ROADMAP.md)。

## 快速开始（本地）

要求：Node ≥ 24、pnpm 12。

```bash
pnpm install
pnpm verify          # 守卫 + 自部署脚本单测 + 全部类型检查/测试 + 构建 + UX + 预算
pnpm dev:web         # Web 客户端（Vite 代理 /api → 127.0.0.1:8787）
pnpm dev:worker      # 本地 Worker（wrangler dev，D1/R2 本地模拟）
pnpm desktop:dev     # 桌面端（Tauri）
```

不连接服务器也能使用：Web 端用 sqlite-wasm + OPFS 持久化（不支持 OPFS 时回退 localStorage 并明确提示），桌面端用本机 SQLite；顶栏显示「仅本机」。

## 同步：部署到你自己的 Cloudflare 免费账号（BYOC）

note 只有「自己的服务器」一种同步方案：不需要注册 note 账号，没有托管服务，文件只经过你自己的账号。详细步骤、升级回滚与排障见 [`docs/deploy.md`](docs/deploy.md)。

**方式一：Deploy to Cloudflare（约 1 分钟）**

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note/tree/main/deploy)

按提示填写 `SETUP_TOKEN`（自己生成一串随机值，例如 `openssl rand -hex 24`），完成后打开分配的 Workers 地址 → 设置 → 同步 → 填写服务器地址 → 测试并继续 → 用 `SETUP_TOKEN` 初始化管理员账号。

**方式二：一条命令**

```bash
pnpm selfhost          # 登录 Cloudflare → 建 D1/R2 → 迁移 → 写密钥 → 构建 → 部署（幂等，可重复运行）
pnpm selfhost:doctor   # 自检：登录/配置/资源/迁移/密钥/健康检查
pnpm selfhost:upgrade  # 升级：先记 D1 Time Travel 回滚点 → 只跑新增迁移 → 重新部署
pnpm selfhost --dry-run        # 只打印计划，不联网不写文件
pnpm selfhost:bundle           # 重新生成仓库里的 deploy/ 独立部署包（Deploy 按钮用）
```

`SETUP_TOKEN` 与 `wrangler.selfhost.toml` 只写在本机且已 gitignore。部署后打开 Worker 域名（或桌面端「设置 → 同步」），填入服务器地址、`SETUP_TOKEN` 完成初始化；密码只在本机用 Argon2id 派生密钥，服务器只保存派生值的哈希。多台设备登录同一账号即可同步（默认 push ≤3 / pull ≤50 条，失败自动减半退避）。

**桌面端远程同步**：桌面端默认本地模式；设置 → 同步 → 填写自己的服务器地址 → 测试并继续 → 登录/初始化后切到该服务器的本地库，首次连接会把本机模式里已有的卡片并入并上传；「断开并切回本地模式」不会删除任何数据。

## 常见命令

| 命令 | 说明 |
|---|---|
| `pnpm check` | 全部包 typecheck + 单测（只显失败） |
| `pnpm test:selfhost` | 自部署脚本纯函数单测 |
| `pnpm test:sync` | Worker 集成同步收敛用例（状态机单测在 `check` 中） |
| `pnpm test:worker` | Worker 鉴权/CAS/幂等/协议/附件/备份/维护 |
| `pnpm test:contract` | Rust LocalDb 契约测试（无 cargo 时明确跳过） |
| `pnpm test:e2e` | Playwright 关键路径 / 无障碍 / 视觉快照 / 基准 |
| `pnpm desktop:release` | 构建 macOS release `.app` + `.dmg` + `SHA256SUMS.txt`（详见 [`docs/release.md`](docs/release.md)） |
| `pnpm verify:ux` | 色板对比度 + 文案快照（已并入 `check`，独立复跑用） |
| `pnpm verify:budget` | 首屏 JS/CSS gzip 预算（先 `pnpm build`） |
| `pnpm verify` | 提交前唯一完成标准 |
| `pnpm close-card <卡ID>` | 任务卡收尾：尾注 + 索引状态 + CHANGELOG Unreleased |
| `pnpm screenshot [场景…]` | headless Chromium 截图核对（home/menu/search/settings/stats） |

## 文档

- 部署到自己的 Cloudflare：[`docs/deploy.md`](docs/deploy.md)
- 发布与签名策略：[`docs/release.md`](docs/release.md)
- 产品与技术方案：[`Note-产品与技术方案-v3.0.md`](Note-产品与技术方案-v3.0.md)（查章节先看 [`docs/spec-index.md`](docs/spec-index.md)）
- 文档索引（任务卡、ADR、体验不变量、度量）：[`docs/README.md`](docs/README.md)
- 贡献指南：[`CONTRIBUTING.md`](CONTRIBUTING.md) · 安全策略：[`SECURITY.md`](SECURITY.md) · 变更日志：[`CHANGELOG.md`](CHANGELOG.md)
- Agent 协作约定：[`AGENTS.md`](AGENTS.md)（写给编码 Agent，也适合人类快速理解仓库约束）

## 许可

开源（许可证待在首个公开版本前确定并补充 `LICENSE` 文件；在此之前请勿直接再分发）。