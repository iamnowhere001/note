# note

本地优先、单账号、BYOC 的卡片笔记：数据先写在本机，离线也能完整记录、搜索与回顾；需要多设备时，部署到**你自己的 Cloudflare 免费账号**（Worker + D1，附件与备份分块存 D1；不需要 R2、Workers Paid 或绑定信用卡）。

- 暖金琥珀配色的极简时间线：写下 → `⌘Enter` 记下，其余交给时间。
- 搜索、标签、每日回顾、随机漫步、热力图统计、卡片联想全部在本地完成；服务端不保存任何派生数据。
- 多设备同步：显式 CAS + 冲突副本，任何编辑都不会被静默覆盖；Web 用 sqlite-wasm OPFS，桌面端（Tauri）用本机 SQLite，按服务器地址分库、可切换本地模式。
- 导出 / 导入 JSON 与备份还原，数据永远属于你。

## 当前状态

| 里程碑 | 主题 | 状态 |
|---|---|---|
| M0–M2 | monorepo 骨架 · 本地优先 Web · 同步与云（鉴权/安全边界/每周备份/附件流水线） | ✅ 已完成 |
| M3–M4 | 回顾与统计 · 桌面快捷记录 · 设置弹窗与字体 · 视觉与交互精修 | ✅ 已完成 |
| M5 | 可装可用：BYOC 自部署、release dmg、E2E/axe/视觉/基准、跨浏览器与配额 | ✅ 本地可复现部分已完成 |
| M6–M7 | 日常回路（PWA、搜索记忆与拼音、主题视图、每周回顾、冲突处理台、版本历史与那年今日、数据小补）· 本地智能与开放（卡片联想、回顾节律、个人 API Token、Passkey、托盘回顾态、语音便签） | ✅ 已完成 |
| M8 | 时间胶囊（协议 V2）· 一键自部署包刷新；年度纸书不做 | ✅ 已完成 |
| 工程整理 | Web 客户端分层目录、样式模块化、文档信息架构、新增守卫与 CI（[ADR-0017](docs/adr/0017-engineering-organization.md)） | ✅ 已完成 |

仍待真实环境验证（不影响本地使用）：

- 真实 Cloudflare 免费层 CPU / D1 实测、R2 恢复演练、7 天国内网络观察（表见 [`docs/reports/M5.md`](docs/reports/M5.md)、[`docs/reports/M0.md`](docs/reports/M0.md)）；
- Apple 签名 / 公证（待拍板，见 [`docs/release.md`](docs/release.md)）；macOS 应用内更新已接入（启动自动检查 → 应用内下载校验 → 重启即更新，见 [ADR-0019](docs/adr/0019-macos-in-app-update.md)）；
- Firefox / 真实 Safari 17 的 OPFS 与移动端触屏真机复核。

路线与待办优先级见 [`docs/ROADMAP.md`](docs/ROADMAP.md)，任务卡状态见 [`docs/tasks/README.md`](docs/tasks/README.md)。

## 下载安装（v0.1.1）

- **macOS（Apple Silicon）**：从 [Releases · v0.1.1](https://github.com/iamnowhere001/note/releases/tag/v0.1.1) 下载 `Note_0.1.1_aarch64.dmg` 与 `SHA256SUMS.txt`，校验后把 `Note.app` 拖进「应用程序」。
- 安装包为 ad-hoc 签名、未公证：首次打开若被 Gatekeeper 拦截，右键「打开」或在「系统设置 → 隐私与安全性」点「仍要打开」，也可执行 `xattr -dr com.apple.quarantine /Applications/Note.app`。
- 完整变更见 [`CHANGELOG.md`](CHANGELOG.md)；Web 版请按下文部署到你自己的 Cloudflare 账号，或本地 `pnpm dev:web`。

## 快速开始（本地）

要求：Node ≥ 24、pnpm 12。

```bash
pnpm install
pnpm verify          # 守卫 + 自部署脚本单测 + 类型检查/单测 + 同步集成 + 本地库契约 + 构建 + 预算
pnpm dev:web         # Web 客户端（Vite 代理 /api → 127.0.0.1:8787）
pnpm dev:worker      # 本地 Worker（wrangler dev，D1 本地模拟）
pnpm desktop:dev     # 桌面端（Tauri）
```

不连接服务器也能使用：Web 端用 sqlite-wasm + OPFS 持久化（不支持 OPFS 时回退 localStorage 并明确提示），桌面端用本机 SQLite；顶栏显示「仅本机」。

## 同步：部署到你自己的 Cloudflare 免费账号（BYOC）

note 只有「自己的服务器」一种同步方案：不需要注册 note 账号，没有托管服务，文件只经过你自己的账号。详细步骤、升级回滚与排障见 [`docs/deploy.md`](docs/deploy.md)。

**方式一：Deploy to Cloudflare（约 1 分钟）**

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy)

部署页不需要填写任何机密，也不绑定 R2/信用卡。完成后打开分配的 Workers 地址（未初始化会进入 `/setup`）→ 点「设置这台服务器」生成一次性连接链接（部署后 60 分钟内有效）→ 打开链接预填密钥 → 设置邮箱和密码。桌面端还支持用 Cloudflare API 令牌在应用内一键部署（设置 → 同步）。

**方式二：一条命令**

```bash
pnpm selfhost          # 登录 Cloudflare → 建 D1 → 迁移 → 写密钥 → 构建 → 部署（幂等，无需 R2/信用卡）
pnpm selfhost:doctor   # 自检：登录/配置/资源/迁移/密钥/健康检查
pnpm selfhost:upgrade  # 升级：先记 D1 Time Travel 回滚点 → 只跑新增迁移 → 重新部署
```

`SETUP_TOKEN` 与 `wrangler.selfhost.toml` 只写在本机且已 gitignore。部署后打开 Worker 域名（或桌面端「设置 → 同步」），按 `/setup` 引导完成初始化；密码只在本机用 Argon2id 派生密钥，服务器只保存派生值的哈希。多台设备登录同一账号即可同步（默认 push ≤3 / pull ≤50 条，失败自动减半退避）。

**桌面端远程同步**：桌面端默认本地模式；设置 → 同步 → 填写自己的服务器地址 → 测试并继续 → 登录/初始化后切到该服务器的本地库，首次连接会把本机模式里已有的卡片并入并上传；「断开并切回本地模式」不会删除任何数据。

## 常见命令

| 命令 | 说明 |
|---|---|
| `pnpm check` | 全部包 typecheck + 单测（只显失败） |
| `pnpm verify` | 提交前唯一完成标准（守卫 + 全部测试 + 构建 + 预算） |
| `pnpm test:sync` / `pnpm test:contract` | 同步收敛集成用例 / LocalDb TS+WASM 与 Rust 契约 |
| `pnpm test:e2e` | Playwright 关键路径 / 无障碍 / 视觉快照 / 基准 |
| `pnpm release <版本>` | 一键发版：版本号/CHANGELOG/verify/deploy/commit/tag/桌面构建/GitHub Release（`--dry-run` 预览，见 [`docs/release.md`](docs/release.md)） |
| `pnpm desktop:release` | 构建 macOS release `.app` + `.dmg` + `SHA256SUMS.txt` + `latest.json`（`--publish` 同时发 GitHub Release） |
| `pnpm selfhost:bundle` | 重新生成 `deploy/` 独立部署包 |
| `pnpm close-card <卡ID>` | 任务卡收尾：尾注 + 索引状态 + CHANGELOG Unreleased |
| `pnpm screenshot [场景…]` | headless Chromium 截图核对（home/menu/search/settings/stats/tag） |

全部脚本（含各子包与独立守卫）见 [`docs/commands.md`](docs/commands.md)。

## 文档

- 架构总览与代码地图：[`docs/architecture/overview.md`](docs/architecture/overview.md)（新人 / Agent 第一次读仓库从这里进）
- 命令总表：[`docs/commands.md`](docs/commands.md)
- 部署到自己的 Cloudflare：[`docs/deploy.md`](docs/deploy.md) · 发布与签名：[`docs/release.md`](docs/release.md)
- 产品与技术主规格：[`docs/spec/Note-产品与技术方案-v3.0.md`](docs/spec/Note-产品与技术方案-v3.0.md)（查章节先看 [`docs/spec-index.md`](docs/spec-index.md)）
- 文档索引（ADR、体验不变量、任务卡、路线图）：[`docs/README.md`](docs/README.md)
- 贡献指南：[`CONTRIBUTING.md`](CONTRIBUTING.md) · 安全策略：[`SECURITY.md`](SECURITY.md) · 变更日志：[`CHANGELOG.md`](CHANGELOG.md)
- Agent 协作约定：[`AGENTS.md`](AGENTS.md)（写给编码 Agent，也适合人类快速理解仓库约束）

## 许可

开源（许可证待在首个公开版本前确定并补充 `LICENSE` 文件；在此之前请勿直接再分发）。