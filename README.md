<p align="center">
  <img src="docs/design/logo/note-logo-icon.svg" width="88" height="88" alt="note">
</p>

<h1 align="center">note.</h1>

<p align="center">
  <strong>一张安静的纸，装得下你所有的想法。</strong><br>
  本地优先、单账号、BYOC（自带云账号）的卡片笔记与知识库。<br>
  数据先写在本机，离线也能完整记录、搜索与回顾；需要多设备时，部署到你自己的 Cloudflare 免费账号。
</p>

<p align="center">
  <a href="https://note-site-13x.pages.dev/"><strong>打开官网</strong></a>
  &nbsp;·&nbsp;
  <a href="https://note.quiet-b42a0e04.workers.dev">在线打开 note</a><br>
  <a href="https://github.com/iamnowhere001/note/releases/tag/v0.2.4"><strong>下载客户端 v0.2.4</strong></a>
</p>

<p align="center">
  <sub>macOS · Windows · Android · Web&nbsp;｜&nbsp;无需注册&nbsp;｜&nbsp;<a href="README_EN.md">English</a></sub>
</p>

> **不是第二大脑。是一张你愿意每天回来的书桌。**
>
> 打开，就是一页等你落笔的纸。

## 一张纸的五个时刻

记 → 找 → 看 → 写 → 守。不是五组并列的功能，而是一条完整的回路；下面截图均来自真实应用与固定演示数据。

### 01 记 · 打开就是一张纸

<p align="center">
  <a href="https://note-site-13x.pages.dev/#chapter-capture">
    <img src="docs/design/readme/hero.webp" width="560" alt="note 首页：顶部输入台与今天写下的三张卡片">
  </a>
</p>

不用先选分类，也不用等网络。打开就能写，`⌘Enter` 记下；桌面端按 `⌘⇧Space`（Windows 为 `Ctrl+Shift+Space`）从任何地方唤出快捷小窗，手机端从底部输入坞点开输入面板，发完一张接着写下一张。离线照写，联网后同步在后台追。

### 02 找 · 想得起来，才算真的记下

<p align="center">
  <a href="https://note-site-13x.pages.dev/#chapter-find">
    <img src="docs/design/readme/search.webp" width="560" alt="note 搜索浮层：搜索「卡片」命中三条笔记并高亮关键词">
  </a>
</p>

中文一两个字也能搜到，支持拼音与首字母，知识库里的文档也在同一个搜索框里。`#标签`、`has:`、`is:`、`after:` 这些条件，像问自己一个问题那样找旧想法；多级标签树、主题视图与卡片联想，让旧卡片重新被看见。

### 03 看 · 记过的东西，会回来找你

<p align="center">
  <a href="https://note-site-13x.pages.dev/#chapter-look">
    <img src="docs/design/readme/map.webp" width="560" alt="note 认知地图：墨色等高线地形上亮起读书、产品、投资、生活等认知高地">
  </a>
</p>

每日回顾、每周回顾、随机漫步、认知地图、思维工具与统计，把散落的卡片连成一条回来的路。首页的「桌边旧笺」、回顾页的「问句信箱」与那年今日、时间胶囊也在。全部在本机计算，可一键关闭。

### 04 写 · 从一张卡片，写成一篇文章

<p align="center">
  <a href="https://note-site-13x.pages.dev/#chapter-write">
    <img src="docs/design/readme/doc.webp" width="560" alt="note 知识库文档页：左侧目录与《把想法写成一页纸》正文里的卡片引用">
  </a>
</p>

知识库与 Markdown 文档，所见即所得与源码双模式。文档能引用卡片，卡片能提到文档（`doc:` 回链、摘成卡片、从卡片起文），共用同一套搜索、同步与备份；支持斜杠命令、专注 / 打字机模式、本机版本历史与批量导入 Markdown，空白文档可从决策记录、读书笔记、项目复盘、周记四个模板起笔。

### 05 守 · 你的数据，走你自己的路

```text
这台设备  →  本机 SQLite / OPFS  ⇢ 可选同步 ⇢  你的 Cloudflare Worker + D1  →  另一台设备
```

先写进本机；要多设备，就部署到你自己的 Cloudflare 免费账号（Worker + D1，不需要 R2，不绑信用卡）。没有 note 账号，没有一台替你保管笔记的服务器。冲突保留双方副本，随时可导出 JSON / ZIP（Markdown + 图片 + manifest，含知识库与文档），也能导入 flomo 备份；学习与回顾进度只随导出备份走，不进同步。

**AI 是可选件，不是发动机。** 默认关闭；在「设置 › 智能」里显式配置 OpenAI 兼容模型后才工作，可保存多套模型随时切换、按自己填的单价估算本月用量。只发送当前卡片附近的最少片段，结果只缓存本机，服务端零 AI。

## 开始使用

### 官网

**入口：[note-site-13x.pages.dev](https://note-site-13x.pages.dev/)**

官方介绍、五个时刻的完整演示、下载与常见问题都在这张页面上；官网本身不加载第三方脚本，不设 Cookie，也不收集阅读行为。

### 在线体验（Web 版）

**入口：[note.quiet-b42a0e04.workers.dev](https://note.quiet-b42a0e04.workers.dev)**

- 这是本项目部署在自己 Cloudflare 免费账号上的公开实例（Worker + D1，不需要 R2 / 信用卡）：打开即可使用 Web 端，无需安装。
- 可以安装成独立应用（PWA）：支持的浏览器在 设置 › 通用 › 安装到主屏 里提供「安装」按钮，iOS / macOS Safari 与 App 内置浏览器则给出可照做的步骤。安装版与浏览器里原有的本地数据互不相通，安装前先在 设置 › 导入导出 导出全部数据，安装后再导入。
- 实例是部署者的个人单账号服务器：访客可以打开页面、本地记录，但只有部署者初始化的账号能登录同步。note 不提供注册与托管服务；想要自己的服务器，见下文「自部署与多设备同步」。
- 国内网络访问 `*.workers.dev` 可能不稳定，可以绑定自己的域名（步骤与提醒见 [`docs/deploy.md`](docs/deploy.md)）。

### 下载安装（macOS / Windows / Android · v0.2.4）

- **macOS（Apple Silicon）**：从 [Releases · v0.2.4](https://github.com/iamnowhere001/note/releases/tag/v0.2.4) 下载 `note-0.2.4-macos-arm64.dmg` 和 `note-0.2.4-macos-arm64.dmg.sha256`，在下载目录执行 `shasum -a 256 -c note-0.2.4-macos-arm64.dmg.sha256` 校验后把 `Note.app` 拖进「应用程序」。安装包为 ad-hoc 签名、未公证；首次打开若被 Gatekeeper 拦截：右键「打开」，或在「系统设置 → 隐私与安全性」点「仍要打开」；也可以执行 `xattr -dr com.apple.quarantine /Applications/Note.app`。
- **Windows（x64，Windows 10 及以上）**：从同一 Release 下载 `note-0.2.4-windows-x64-setup.exe` 和 `note-0.2.4-windows-x64-setup.exe.sha256`，校验后运行安装（免管理员权限）。PowerShell 校验：`(Get-FileHash .\note-0.2.4-windows-x64-setup.exe -Algorithm SHA256).Hash` 与 `Get-Content .\note-0.2.4-windows-x64-setup.exe.sha256` 里的哈希对照。安装包未签名，首次运行若被 SmartScreen 拦截：点「更多信息 → 仍要运行」；ARM 设备经 x64 模拟运行；WebView2 缺失时安装器自动安装；卸载不删除本地数据。
- **Android（arm64-v8a，Android 8 及以上，小米 / HyperOS 等国产 ROM）**：从同一 Release 下载 `Note_0.2.4_arm64-v8a.apk` 和 `SHA256SUMS.txt`，核对哈希后安装（浏览器下载安装包直装，不走应用商店）。首次提示「禁止安装未知应用」时给浏览器 / 文件管理授权「安装未知应用」；HyperOS 若开启「纯净模式」需先关闭或安装时选「仍要安装」，部分版本会二次确认「继续安装」。之后覆盖安装即可保留本地数据（同签名 + 递增 versionCode）；要在后台及时同步与到点提醒，可在「设置 → 应用管理 → Note」把省电策略设为「无限制」并允许自启动（自愿）。手机端还可以把微信 / 浏览器里的文字分享到 Note（自动打开输入面板并预填）、长按图标用快捷方式（写一条 / 每日回顾 / 随机漫步）、开启每日回顾系统通知；新版本在「关于」里提示，由系统浏览器下载安装包。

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

`SETUP_TOKEN` 与 `wrangler.selfhost.toml` 只写在本机且已 gitignore。部署后打开 Worker 域名，在 `/setup` 单页填邮箱与密码（+ 可选初始化口令）完成初始化；密码由 Worker 用 PBKDF2-SHA256（100,000 次）加盐哈希后保存，不存明文。多台设备登录同一账号，或用一次性配对链接接入即可同步（协议 v3：首次快照，单批上限由服务端下发——免费层实测 push 2 / pull 30 条，失败自动减半退避；维护由每 10 分钟一次的 Cloudflare Cron 完成）。从协议 2 旧版本升级后需运行 `pnpm recovery:owner` 再经 `/setup` 重设密码。

**桌面端远程同步**：桌面端默认本地模式。设置 → 同步 → 打开云同步开关 → 用 Cloudflare 令牌一键部署，或粘贴配对链接 / 填自己的服务器地址 → 测试并继续 → 登录/初始化后切到该服务器的本地库；首次连接会把本机模式里已有的卡片并入并上传；「断开并切回本地模式」不会删除任何数据。

## 本地开发

要求：Node ≥ 24、pnpm 12。

```bash
pnpm install
pnpm dev                       # 同时起 Web（Vite :5173）与本地 Worker（wrangler :8787）
pnpm dev:web                   # 只起 Web 客户端（Vite :5173，代理 /api → 127.0.0.1:8787）
pnpm dev:worker                # 只起本地 Worker（wrangler dev，D1 本地模拟）
pnpm desktop:dev               # 桌面端（Tauri）
pnpm --filter @note/site dev   # 官网本地预览（Astro，:4321）
pnpm verify                    # 提交前质量门：守卫 + 全部测试 + 覆盖率 + 构建 + 预算 + 文档事实
pnpm verify:full               # 合入/发版前全量门：verify + Playwright E2E（含 axe / 视觉）
```

开发时请打开 <strong>http://localhost:5173</strong>（源码改动经 Vite 热更新/自动刷新；同一浏览器只保留一个 5173 标签页，多开时非主标签页会停在「另一个标签页正在使用本地数据…」）。<strong>http://localhost:8787</strong> 由 wrangler 托管上一次 `pnpm build` 产出的 `apps/web/dist`，只用于联调 API / 自部署流程，源码改动要重新构建后才会出现在那里。

不连接服务器也能使用：Web 端用 sqlite-wasm + OPFS 持久化（不支持 OPFS 时回退 localStorage 并明确提示），桌面端用本机 SQLite；侧栏品牌旁显示同步状态图标（悬停提示、点击进入同步设置；手机端在顶栏显示同步状态，点一下进入同步设置，笔记流顶部下拉即可立即同步）。官网是独立静态站（`apps/site`，Astro，零运行时依赖）。

## 常见命令

| 场景                  | 命令                                                              | 说明                                                                                                                                                                                                                                                                  |
| --------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 本地改动快速自检      | `pnpm check`                                                      | 全部包 typecheck + 单测（只显失败）                                                                                                                                                                                                                                   |
| 提交前完整验证        | `pnpm verify`                                                     | 提交前完成标准：守卫 + 全部测试 + 覆盖率 + 构建 + 预算 + 文档事实                                                                                                                                                                                                     |
| 合入 / 发版前全量验证 | `pnpm verify:full`                                                | `verify` + Playwright E2E（含 axe / 视觉快照）；发版默认包含                                                                                                                                                                                                          |
| 单跑集成 / 契约测试   | `pnpm test:sync` · `pnpm test:contract`                           | 同步收敛集成用例 / LocalDb TS+WASM 与 Rust 契约                                                                                                                                                                                                                       |
| 跑端到端测试          | `pnpm test:e2e`                                                   | Playwright 关键路径 / 无障碍 / 视觉快照 / 基准                                                                                                                                                                                                                        |
| 发版                  | `pnpm release <版本>`                                             | 版本号 / CHANGELOG / verify / deploy / commit / tag / 桌面构建 / GitHub Release（`--dry-run` 预览，见 [`docs/release.md`](docs/release.md)）                                                                                                                          |
| 构建桌面安装包        | `pnpm desktop:release`                                            | macOS release `.app` + 规范命名安装包与更新包（`.dmg` / `.dmg.sha256` / `.app.tar.gz` + `.sha256` + `.sig`）+ `latest.json`（`--publish` 同时发 GitHub Release）；Windows 安装包由 GitHub Actions 的 Windows runner 构建上传，见 [`docs/release.md`](docs/release.md) |
| 构建 Android 安装包   | `pnpm --filter @note/mobile run android:build`                    | release 签名 APK（arm64-v8a，需 JDK 17+ / Android SDK / NDK 与 `~/.tauri/note-android.properties`）；CI 见 `.github/workflows/android.yml`，发版由 `pnpm release` 的 `android` 阶段触发                                                                               |
| 官网预览 / 构建       | `pnpm --filter @note/site dev` · `pnpm --filter @note/site build` | Astro 静态站，构建时执行预算 / 链接 / CSP 自检                                                                                                                                                                                                                        |
| 刷新自部署包          | `pnpm selfhost:bundle`                                            | 重新生成 `deploy/` 独立部署包                                                                                                                                                                                                                                         |
| 任务卡收尾            | `pnpm close-card <卡ID>`                                          | 尾注 + 索引状态 + CHANGELOG Unreleased                                                                                                                                                                                                                                |
| 截图核对              | `pnpm screenshot [场景…]`                                         | headless Chromium 截图到 `.screenshots/latest/`（浅色 / 深色 / 移动三份，`--out` 可改目录）                                                                                                                                                                           |

全部脚本（含各子包与独立守卫）见 [`docs/commands.md`](docs/commands.md)。

## 项目状态

当前已落地：Web（可安装为 PWA）、macOS / Windows 桌面端、Android 手机客户端（APK 直装：分享接入 / 快捷方式 / 每日回顾通知 / 「关于」页更新提示）、BYOC 自部署同步（协议 v3）、知识库文档、可选 AI 能力（多模型配置与用量估算）、思维工具、回看闭环与 [note. 官网](https://note-site-13x.pages.dev/)。

仍待真实环境验证（不影响本地使用）：

- 真实 Cloudflare 免费层 CPU / D1 实测、R2 恢复演练、7 天国内网络观察（表见 [`docs/reports/M5.md`](docs/reports/M5.md)、[`docs/reports/M0.md`](docs/reports/M0.md)）；
- Apple 签名 / 公证（待拍板，见 [`docs/release.md`](docs/release.md)）；桌面端应用内更新已接入（macOS 与 Windows：启动自动检查 → 应用内下载校验 → 重启即更新，见 [ADR-0019](docs/adr/0019-macos-in-app-update.md)）；
- Firefox / 真实 Safari 17 的 OPFS 与移动端触屏真机复核。

路线与待办优先级见 [`docs/ROADMAP.md`](docs/ROADMAP.md)，任务卡状态见 [`docs/tasks/README.md`](docs/tasks/README.md)，设计主张与视觉规范见 [`docs/design/visual-system.md`](docs/design/visual-system.md)。

## 文档

- **第一次读仓库**：架构总览与代码地图 → [`docs/architecture/overview.md`](docs/architecture/overview.md)
- **官网**：设计方案与页面结构 → [`docs/archive/official-site.md`](docs/archive/official-site.md)（源码在 `apps/site`）
- **命令总表**：全部脚本与守卫 → [`docs/commands.md`](docs/commands.md)
- **部署与发布**：部署到自己的 Cloudflare → [`docs/deploy.md`](docs/deploy.md) · Agent 部署/升级 → [`docs/AGENT-INSTALL.md`](docs/AGENT-INSTALL.md)、[`docs/AGENT-UPGRADE.md`](docs/AGENT-UPGRADE.md) · 发布与签名 → [`docs/release.md`](docs/release.md)
- **产品与技术主规格**：主文档 → [`docs/spec/Note-产品与技术方案-v3.0.md`](docs/spec/Note-产品与技术方案-v3.0.md)（查章节先看 [`docs/spec-index.md`](docs/spec-index.md)）
- **文档索引**：ADR、体验不变量、任务卡、路线图 → [`docs/README.md`](docs/README.md)
- **参与和约定**：贡献指南 → [`CONTRIBUTING.md`](CONTRIBUTING.md) · 安全策略 → [`SECURITY.md`](SECURITY.md) · 变更日志 → [`CHANGELOG.md`](CHANGELOG.md) · Agent 协作约定 → [`AGENTS.md`](AGENTS.md)（写给编码 Agent，也适合人类快速理解仓库约束）

## 许可

源码公开；许可证待首个公开版本前确定并补充 `LICENSE` 文件，在此之前请勿直接再分发。
