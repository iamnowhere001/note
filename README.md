<p align="center">
  <img src="docs/design/logo/note-logo-icon.svg" width="88" height="88" alt="note">
</p>

<h1 align="center">note.</h1>

<p align="center">
  本地优先、单账号、BYOC（自带云账号）的卡片笔记。<br>
  数据先写在本机，离线也能完整记录、搜索与回顾；需要多设备时，部署到你自己的 Cloudflare 免费账号。
</p>

<p align="center">
  <a href="https://note.quiet-b42a0e04.workers.dev"><strong>在线体验（免安装）</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/iamnowhere001/note/releases/tag/v0.1.5"><strong>下载 macOS 版 v0.1.5</strong></a>
  &nbsp;·&nbsp;
  <a href="docs/deploy.md"><strong>部署到自己的服务器</strong></a>
</p>

## 核心体验

- **顺手记录**：暖金琥珀配色的极简时间线，写下 → `⌘Enter` 记下，其余交给时间。
- **本地完成**：搜索、标签、每日回顾、随机漫步、热力图统计、卡片联想全部在本机运行，服务端不保存任何派生数据。
- **同步不丢编辑**：显式 CAS + 冲突副本，任何编辑都不会被静默覆盖；Web 端用 sqlite-wasm + OPFS，桌面端（Tauri）用本机 SQLite，按服务器地址分库、可切换本地模式。
- **数据属于你**：导出 / 导入 JSON 与备份还原。

## 开始使用

### 在线体验（Web 版）

**入口：[note.quiet-b42a0e04.workers.dev](https://note.quiet-b42a0e04.workers.dev)**

- 这是本项目部署在自己 Cloudflare 免费账号上的公开实例（Worker + D1，不需要 R2 / 信用卡）：打开即可使用 Web 端，无需安装。
- 实例是部署者的个人单账号服务器：访客可以打开页面、本地记录，但只有部署者初始化的账号能登录同步。note 不提供注册与托管服务；想要自己的服务器，见下文「自部署与多设备同步」。
- 国内网络访问 `*.workers.dev` 可能不稳定，可以绑定自己的域名（步骤与提醒见 [`docs/deploy.md`](docs/deploy.md)）。

### 下载安装（macOS · v0.1.5）

适用于 Apple Silicon：

1. 从 [Releases · v0.1.5](https://github.com/iamnowhere001/note/releases/tag/v0.1.5) 下载 `Note_0.1.5_aarch64.dmg` 和 `SHA256SUMS.txt`，校验后把 `Note.app` 拖进「应用程序」。
2. 安装包为 ad-hoc 签名、未公证。首次打开若被 Gatekeeper 拦截：右键「打开」，或在「系统设置 → 隐私与安全性」点「仍要打开」；也可以执行 `xattr -dr com.apple.quarantine /Applications/Note.app`。

完整变更见 [`CHANGELOG.md`](CHANGELOG.md)。暂时不想安装的话，可以直接打开[在线入口](https://note.quiet-b42a0e04.workers.dev)，或按下文自部署到你自己的 Cloudflare 账号，或[本地运行](#本地开发)。

## 自部署与多设备同步（BYOC）

note 只有「自己的服务器」一种同步方案：不需要注册 note 账号，没有托管服务，文件只经过你自己的 Cloudflare 账号。附件与备份分块存在 D1，不需要 R2、Workers Paid 或绑定信用卡。详细步骤、升级回滚与排障见 [`docs/deploy.md`](docs/deploy.md)；让 Agent 代部署/升级见 [`docs/AGENT-INSTALL.md`](docs/AGENT-INSTALL.md)、[`docs/AGENT-UPGRADE.md`](docs/AGENT-UPGRADE.md)。

**方式一：Deploy to Cloudflare（约 1 分钟）**

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy)

1. 点按钮部署。部署页不需要填写任何机密，也不绑定 R2 / 信用卡。
2. 打开分配的 Workers 地址（未初始化会进入 `/setup` 单页），填邮箱和密码（至少 12 位；可选初始化口令，Deploy 按钮未设置可留空）创建第一个账号。
3. 其他设备：同一地址登录，或在已连接设备「设置 → 同步 → 添加设备」生成一次性配对链接（10 分钟内有效、只能用一次）在新设备打开或粘贴。

桌面端还支持用 Cloudflare API 令牌在应用内一键部署（设置 → 同步）。

**方式二：一条命令**

```bash
pnpm selfhost           # 登录 Cloudflare → 建 D1 → 迁移 → 写密钥 → 构建 → 部署（幂等，无需 R2/信用卡）
pnpm selfhost:doctor    # 自检：登录/配置/资源/迁移/密钥/健康检查
pnpm selfhost:upgrade   # 升级：先记 D1 Time Travel 回滚点 → 只跑新增迁移 → 重新部署
pnpm recovery:owner     # 忘记密码：清空凭据并撤销全部会话，再打开 /setup 重设
```

`SETUP_TOKEN` 与 `wrangler.selfhost.toml` 只写在本机且已 gitignore。部署后打开 Worker 域名，在 `/setup` 单页填邮箱与密码（+ 可选初始化口令）完成初始化；密码由 Worker 用 PBKDF2-SHA256（100,000 次）加盐哈希后保存，不存明文。多台设备登录同一账号，或用一次性配对链接接入即可同步（协议 v3：首次快照、默认 push ≤20 / pull ≤50 条，失败自动减半退避；维护由每 10 分钟一次的 Cloudflare Cron 完成）。从协议 2 旧版本升级后需运行 `pnpm recovery:owner` 再经 `/setup` 重设密码。

**桌面端远程同步**：桌面端默认本地模式。设置 → 同步 → 打开云同步开关 → 用 Cloudflare 令牌一键部署，或粘贴配对链接 / 填自己的服务器地址 → 测试并继续 → 登录/初始化后切到该服务器的本地库；首次连接会把本机模式里已有的卡片并入并上传；「断开并切回本地模式」不会删除任何数据。

## 本地开发

要求：Node ≥ 24、pnpm 12。

```bash
pnpm install
pnpm dev             # 一条命令同时起 Web（Vite :5173）与本地 Worker（wrangler :8787）
pnpm dev:web         # 只起 Web 客户端（Vite :5173，代理 /api → 127.0.0.1:8787）
pnpm dev:worker      # 只起本地 Worker（wrangler dev，D1 本地模拟）
pnpm desktop:dev     # 桌面端（Tauri）
pnpm verify          # 提交前质量门：守卫 + 自部署脚本单测 + 类型检查/单测 + 覆盖率 + 同步集成 + 本地库契约 + 构建 + 预算 + 文档事实
pnpm verify:full     # 合入/发版前全量门：verify + Playwright E2E（含 axe / 视觉）
```

开发时请打开 **http://localhost:5173**（源码改动经 Vite 热更新/自动刷新；同一浏览器只保留一个 5173 标签页，多开时非主标签页会停在「另一个标签页正在使用本地数据…」）。**http://localhost:8787** 由 wrangler 托管上一次 `pnpm build` 产出的 `apps/web/dist`，只用于联调 API / 自部署流程，源码改动要重新构建后才会出现在那里。

不连接服务器也能使用：Web 端用 sqlite-wasm + OPFS 持久化（不支持 OPFS 时回退 localStorage 并明确提示），桌面端用本机 SQLite；顶栏显示「仅本机」。

## 常见命令

| 场景 | 命令 | 说明 |
|---|---|---|
| 本地改动快速自检 | `pnpm check` | 全部包 typecheck + 单测（只显失败） |
| 提交前完整验证 | `pnpm verify` | 提交前完成标准：守卫 + 全部测试 + 覆盖率 + 构建 + 预算 + 文档事实 |
| 合入 / 发版前全量验证 | `pnpm verify:full` | `verify` + Playwright E2E（含 axe / 视觉快照）；发版默认包含 |
| 单跑集成 / 契约测试 | `pnpm test:sync` · `pnpm test:contract` | 同步收敛集成用例 / LocalDb TS+WASM 与 Rust 契约 |
| 跑端到端测试 | `pnpm test:e2e` | Playwright 关键路径 / 无障碍 / 视觉快照 / 基准 |
| 发版 | `pnpm release <版本>` | 版本号 / CHANGELOG / verify / deploy / commit / tag / 桌面构建 / GitHub Release（`--dry-run` 预览，见 [`docs/release.md`](docs/release.md)） |
| 构建桌面安装包 | `pnpm desktop:release` | macOS release `.app` + `.dmg` + `SHA256SUMS.txt` + `latest.json`（`--publish` 同时发 GitHub Release） |
| 刷新自部署包 | `pnpm selfhost:bundle` | 重新生成 `deploy/` 独立部署包 |
| 任务卡收尾 | `pnpm close-card <卡ID>` | 尾注 + 索引状态 + CHANGELOG Unreleased |
| 截图核对 | `pnpm screenshot [场景…]` | headless Chromium 截图（home/menu/search/settings/stats/tag） |

全部脚本（含各子包与独立守卫）见 [`docs/commands.md`](docs/commands.md)。

## 项目状态

| 里程碑 | 主题 | 状态 |
|---|---|---|
| M0–M2 | monorepo 骨架 · 本地优先 Web · 同步与云（鉴权/安全边界/每周备份/附件流水线） | ✅ 已完成 |
| M3–M4 | 回顾与统计 · 桌面快捷记录 · 设置弹窗与字体 · 视觉与交互精修 | ✅ 已完成 |
| M5 | 可装可用：BYOC 自部署、release dmg、E2E/axe/视觉/基准、跨浏览器与配额 | ✅ 本地可复现部分已完成 |
| M6–M7 | 日常回路（PWA、搜索记忆与拼音、主题视图、每周回顾、冲突处理台、版本历史与那年今日、数据小补）· 本地智能与开放（卡片联想、回顾节律、个人 API Token、Passkey、托盘回顾态、语音便签） | ✅ 已完成 |
| M8 | 时间胶囊（协议 V2）· 一键自部署包刷新；年度纸书不做 | ✅ 已完成 |
| 工程整理 | Web 客户端分层目录、样式模块化、文档信息架构、新增守卫与 CI（[ADR-0017](docs/adr/0017-engineering-organization.md)） | ✅ 已完成 |
| M34–M39 | 同步设置页产品化（开关默认关）· 一次性配对链接 · `/setup` 单页初始化 · 协议 v3（快照/索引化/整批原子）· 维护 Cron · 服务端 PBKDF2（[ADR-0023](docs/adr/0023-sync-protocol-v3.md) … [ADR-0026](docs/adr/0026-maintenance-cron.md)） | ✅ 已完成（真实账号 CPU 待复核） |

仍待真实环境验证（不影响本地使用）：

- 真实 Cloudflare 免费层 CPU / D1 实测、R2 恢复演练、7 天国内网络观察（表见 [`docs/reports/M5.md`](docs/reports/M5.md)、[`docs/reports/M0.md`](docs/reports/M0.md)）；
- Apple 签名 / 公证（待拍板，见 [`docs/release.md`](docs/release.md)）；macOS 应用内更新已接入（启动自动检查 → 应用内下载校验 → 重启即更新，见 [ADR-0019](docs/adr/0019-macos-in-app-update.md)）；
- Firefox / 真实 Safari 17 的 OPFS 与移动端触屏真机复核。

路线与待办优先级见 [`docs/ROADMAP.md`](docs/ROADMAP.md)，任务卡状态见 [`docs/tasks/README.md`](docs/tasks/README.md)。

## 文档

- **第一次读仓库**：架构总览与代码地图 → [`docs/architecture/overview.md`](docs/architecture/overview.md)
- **命令总表**：全部脚本与守卫 → [`docs/commands.md`](docs/commands.md)
- **部署与发布**：部署到自己的 Cloudflare → [`docs/deploy.md`](docs/deploy.md) · Agent 部署/升级 → [`docs/AGENT-INSTALL.md`](docs/AGENT-INSTALL.md)、[`docs/AGENT-UPGRADE.md`](docs/AGENT-UPGRADE.md) · 发布与签名 → [`docs/release.md`](docs/release.md)
- **产品与技术主规格**：主文档 → [`docs/spec/Note-产品与技术方案-v3.0.md`](docs/spec/Note-产品与技术方案-v3.0.md)（查章节先看 [`docs/spec-index.md`](docs/spec-index.md)）
- **文档索引**：ADR、体验不变量、任务卡、路线图 → [`docs/README.md`](docs/README.md)
- **参与和约定**：贡献指南 → [`CONTRIBUTING.md`](CONTRIBUTING.md) · 安全策略 → [`SECURITY.md`](SECURITY.md) · 变更日志 → [`CHANGELOG.md`](CHANGELOG.md) · Agent 协作约定 → [`AGENTS.md`](AGENTS.md)（写给编码 Agent，也适合人类快速理解仓库约束）

## 许可

开源（许可证待在首个公开版本前确定并补充 `LICENSE` 文件；在此之前请勿直接再分发）。