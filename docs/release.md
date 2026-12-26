# 发布与更新

何时读我：打桌面安装包、发 Web 新版本、处理客户端协议不兼容或准备上自动更新前。

## 版本号规则

同一版本号必须同时存在于五处（`pnpm release` 自动同步并校验，`pnpm desktop:release` 也会校验这五处与 Worker）：

| 位置 | 作用 |
|---|---|
| `package.json` | Web 构建注入 `__NOTE_VERSION__` 与 `dist/version.json`；根包版本 |
| `apps/desktop/package.json` | 桌面包版本 |
| `apps/desktop/src-tauri/tauri.conf.json` | 安装包版本（dmg 文件名 `Note_<version>_<arch>.dmg`） |
| `apps/desktop/src-tauri/Cargo.toml`（+ `Cargo.lock` 的 `note-desktop`） | Rust crate 版本；提前同步 lock，避免构建后才弄脏工作区 |
| `apps/worker/src/types.ts` 的 `APP_VERSION` | `GET /api/v1/health` 返回的 `version`（只增可选字段，旧客户端不受影响） |

规则：`0.x.y`（未到 1.0）；破坏性同步协议变更必须升 `PROTOCOL` 并让旧客户端得到 426（`docs/adr/` 先写 ADR）。
升级步骤：**直接运行 `pnpm release <patch|minor|major|x.y.z>`**（见下节），不要手改版本号。

## 一条命令发版（推荐）

```bash
pnpm release minor --dry-run   # 先看计划：版本变化、CHANGELOG 归档条目、将执行的阶段与写入的文件（不写盘）
pnpm release minor             # 一条命令走完全部阶段（当前分支要求 main、工作区干净）
pnpm release 0.2.0 --no-e2e    # 显式版本号，并跳过默认的 Playwright e2e 阶段（默认包含 e2e）
```

阶段（按顺序执行；`e2e` 与 `desktop` 同时启用时并发执行，每步打印耗时；失败会提示用 `--from <阶段>` 续跑，不必重跑前面）：

| 阶段 | 做什么 | 对应手动命令 |
|---|---|---|
| `preflight` | 工作区干净、分支为 `main`、tag 不存在、本地不落后/分叉于 `origin/main`、updater 私钥存在、gh 凭据可用（环境变量 / `gh auth status` / macOS 钥匙串）、本机配置了自部署时 wrangler 已登录 | — |
| `bump` | 五处版本号同步（含 `Cargo.lock`）+ `CHANGELOG.md` 的 Unreleased 归档为 `[x.y.z] - 日期` 并保留空 Unreleased + `README.md`「下载安装」段更新 | 手工改 8 个文件 |
| `verify` | 并行质量门（守卫 → 并行测试/构建 → 覆盖率与预算） | `pnpm verify` |
| `e2e` | 默认包含（`--no-e2e` 跳过）：Playwright 全量 E2E（关键路径 / 无障碍 / 视觉快照）；用生产构建产物 + `vite preview`，默认多 worker（`E2E_WORKERS` 可覆盖）；与 `desktop` 并发 | `pnpm test:e2e` |
| `desktop` | `tauri build`（复用 turbo 缓存的 Web 构建）→ `SHA256SUMS.txt` / `latest.json` / `Note.app.tar.gz(.sig)`；与 `e2e` 并发 | `pnpm desktop:release` |
| `bundle` | 复用已构建的 `apps/web/dist` 重新生成 `deploy/`（校验 `dist/version.json` 与版本一致） | `pnpm selfhost:bundle --reuse-dist` |
| `commit` | `chore(release): v<version>` 提交（版本文件 + CHANGELOG + README + `deploy/`）+ 附注 tag `v<version>` | `git commit` + `git tag -a` |
| `publish` | `git push` 分支与 tag + `gh release create/edit --latest` + 上传 5 个产物（幂等）+ 回查产物齐全且为 Latest | `gh release create` + `gh release upload` |
| `deploy` | 推送 `deploy/` 到 `note-deploy`；本机已配置自部署（`wrangler.selfhost.toml` + `.env.selfhost`）时顺带 `selfhost:upgrade --reuse-dist`，随后跑 `selfhost:doctor` 自检 | `pnpm selfhost:publish`（+ `pnpm selfhost:upgrade` + `pnpm selfhost:doctor`） |

`e2e` 与 `desktop` 互不依赖（都只依赖 `verify` 产出的 `apps/web/dist` 与 `bump` 后的版本文件）：同时启用时并发跑，任一失败都不会进入 `bundle` / `commit` / `publish` / `deploy`；失败后按提示用 `--from <阶段>` 续跑（如 `--from desktop` 补桌面构建及其后的 bundle / commit / publish / deploy，`--from publish` 只补推送与部署）。

常用选项：

```bash
pnpm release --from verify         # 续跑：bump 已改盘，修复后从 verify 继续（版本取 package.json 当前值）
pnpm release --from publish        # 续跑：产物已生成，只补推送与 GitHub Release（幂等）
pnpm release minor --skip publish,deploy   # 只做本地发布（commit + tag + 桌面产物），不推远端
pnpm release minor --skip desktop          # 只发 Web / 部署包（不构建桌面端）
pnpm release minor --reuse-bundle          # 复用已有 target/release/bundle 产物（--skip-build）
pnpm release minor --notes-file notes.md   # 自定义 GitHub Release 说明（默认取 CHANGELOG 该版本段）
```

发版前唯一要人工确认的：`CHANGELOG.md` 的 Unreleased 已写好本次变更（`pnpm close-card` 会自动追加）、`gh` 凭据可用、`~/.tauri/note.key` 存在（首次生成见下文）。`pnpm release --dry-run` 会一次性把这些检查结果显示出来。

**GitHub 凭据来源（按顺序）**：环境变量 `GH_TOKEN` / `GITHUB_TOKEN` → `gh auth status` 已登录 → macOS 钥匙串。钥匙串读取由 `scripts/gh-auth.mjs` 完成，依次尝试 service `GitHub - https://api.github.com` 与 `gh:github.com`（`security find-generic-password -s <service> -w`），命中后仅注入当前发布进程的 `GH_TOKEN`，不会写入仓库或打印 token。可用下面的命令存入钥匙串：

```bash
security add-generic-password -s "GitHub - https://api.github.com" -a <GitHub 账号> -w "<token>"
```

## 桌面端发布（`pnpm desktop:release`）

```bash
pnpm desktop:release                    # 校验版本一致 → tauri build（带 updater 签名）→ 检查签名 → SHA256SUMS.txt + latest.json
pnpm desktop:release --skip-build       # 复用已有 target/release/bundle 产物重新算校验和与 latest.json
pnpm desktop:release --publish          # 同时创建/更新 GitHub Release（--latest）并上传全部产物（幂等）
pnpm desktop:release --skip-build --publish --notes-file target/release/bundle/RELEASE_NOTES.md
pnpm desktop:release --dry-run          # 只打印计划
```

产物（均在仓库根 `target/`，已 gitignore）：

- `target/release/bundle/macos/Note.app`
- `target/release/bundle/macos/Note.app.tar.gz` 与 `Note.app.tar.gz.sig`（应用内更新包与 minisign 签名）
- `target/release/bundle/dmg/Note_<version>_<arch>.dmg`
- `target/release/bundle/SHA256SUMS.txt`
- `target/release/bundle/latest.json`（应用内更新清单，字段 `version` / `pub_date` / `notes` / `platforms.darwin-<arch>.{signature,url}`；`notes` 自动取 `CHANGELOG.md` 对应版本段，缺失时回退 `Note vX`，应用内按小标题分组展示更新内容）

校验与安装：

```bash
cd target/release/bundle/dmg && shasum -a 256 -c ../SHA256SUMS.txt
codesign --verify --deep --strict ../macos/Note.app   # 整包签名自洽（ad-hoc 也必须是整包签名）
# 把 Note.app 拖到「应用程序」后首次打开（macOS 15 Sequoia 及更新系统）：
# 1) 双击 Note，弹「Apple 无法验证…」时点「完成」（不要拖进废纸篓）
# 2) 系统设置 → 隐私与安全性 → 安全性 → 点「仍要打开」→ 输密码 → 再次「仍要打开」
#    （「仍要打开」按钮只在拦截后约 1 小时内出现；macOS 15 起右键 → 打开已失效）
# 3) 仅当仍提示「已损坏，无法打开」时兜底：
sudo xattr -dr com.apple.quarantine /Applications/Note.app
```

## Windows 桌面端构建与发布（GitHub Actions）

Windows 安装包只能在 Windows 上构建（Tauri 不支持从 macOS 交叉编译）；本机 macOS 不跑 Windows 构建，由 `.github/workflows/windows-desktop.yml` 在 `windows-latest` 上完成，更新包仍用同一把 minisign 私钥签名、由现有 `plugins.updater.pubkey` 校验。

前置（一次性）：在 GitHub 仓库 `Settings → Secrets and variables → Actions` 配置 `TAURI_SIGNING_PRIVATE_KEY`（`~/.tauri/note.key` 的内容）与 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`（密钥有口令时）。缺 `TAURI_SIGNING_PRIVATE_KEY` 时 workflow 第二步直接失败，不浪费一次构建。

触发方式：

| 触发 | 行为 |
|---|---|
| `workflow_dispatch`（Actions → Windows desktop build → Run workflow） | 构建并上传 workflow artifact（`note-windows-<ref>`：安装包、更新包签名 `.exe.sig`、校验和、清单片段）；**不触碰 GitHub Release**；勾选 `upload_to_release` 才上传到已有同名 Release |
| `release: published` | macOS `pnpm release` 创建 Release 后自动触发：构建 → 上传 NSIS 安装包 / 更新包 / 签名 / `SHA256SUMS-windows.txt` 到该 Release → 下载已有 `latest.json`、合并 `windows-x86_64` 条目（保留 macOS 条目与 `notes` / `pub_date`）→ 最后覆盖上传 `latest.json` |

产物（Windows 构建机 `target/release/bundle/`，不入库）：

- `nsis/Note_<version>_x64-setup.exe`（NSIS 安装包，`bundle.windows.nsis.installMode = currentUser`：装到用户目录、免管理员权限，应用内更新免 UAC）
- `nsis/Note_<version>_x64-setup.exe.sig`（Tauri 2 以 NSIS 安装包本身作为应用内更新包，签名为 minisign `.exe.sig`；`plugins.updater.windows.installMode = quiet` 静默安装）
- `windows/SHA256SUMS-windows.txt`（安装包 / 更新包 / 签名的 SHA-256）
- `windows/latest-windows.json`（Windows 更新清单片段，`platforms.windows-x86_64`）

本地可验证的链路（macOS 上，不联网、不发布）：

```bash
pnpm test:release                     # 纯函数 + CLI 端到端单测（prepare / merge / chain / publish 计划）
# 演练全链路：真实 latest.json 合并 + prepare 落盘，publish 只打印计划（不调 gh、不联网）：
#   用临时目录模拟 Windows 产物（各放一份空文件即可）后执行：
pnpm desktop:release:win chain --bundle-dir <bundle-dir> --existing <已有 latest.json> --out <out-dir>
# 只打印计划（不写盘、不依赖产物）：
pnpm desktop:release:win chain --dry-run --bundle-dir <bundle-dir> --existing <已有 latest.json>
# 真实上传（CI 或本地 gh 已登录时）：
pnpm desktop:release:win publish --bundle-dir target/release/bundle --version <x.y.z> --tag v<x.y.z>
```

README 的「下载安装（macOS / Windows · v…）」段与顶部下载入口由 `pnpm release` 经 `scripts/release-lib.mjs` 自动重写为双平台版本（文件名、校验命令与 SmartScreen 说明）；发版时无需手改。

`publish` 顺序：先上传安装包 / 更新包 / 签名 / 校验和，最后覆盖上传合并后的 `latest.json`，避免清单先于产物可见；Release 必须由 macOS 发布先行创建且版本一致（版本不一致直接失败，不写清单）。

分发说明（无开发者账号）：安装包为未签名的 NSIS `.exe`，首次运行会被 SmartScreen 提示「Windows 已保护你的电脑」——点「更多信息 → 仍要运行」即可（对应 macOS 的 Gatekeeper 放行）。应用内更新校验的是 Tauri updater 的 minisign 签名，不依赖 Authenticode 代码签名证书；无需微软开发者账号。系统要求 Windows 10 及以上 x64（ARM 设备经 x64 模拟运行；WebView2 运行时由 NSIS bootstrapper 按需安装，Win11 自带）。

Windows 运行时行为（M103-02 / ADR-0059）：单实例由 `tauri-plugin-single-instance` 保证，重复启动或打开 `note://` 深链都复用已运行实例；导出 / 备份写入系统 Downloads（重定向时跟随已知文件夹，缺失回退用户目录），导出的成功提示可在资源管理器中定位；菜单为 文件/编辑/视图/窗口，托盘用彩色应用图标（左键打开主窗口、右键菜单）；语音便签与系统 Toast 通知不提供（每日回顾提醒以应用内轻提示呈现），`note://` 协议与更新安装依赖 NSIS 安装包完成注册与替换。

## 签名与公证：两条路线（**待拍板**）

当前仓库没有配置 Apple Developer 签名身份，`tauri.conf.json` 配了 `bundle.macOS.signingIdentity: "-"` 与 `hardenedRuntime: false`：`tauri build` 产出 **ad-hoc 整包签名、未公证** 的 `.app`/`.dmg`（免费，不需要 Apple 账号）。两点都要保留：
- **必须是整包签名**——不配 `signingIdentity` 时只有主程序被链接器临时签名（`Contents/_CodeSignature` 不存在、`codesign --verify --deep --strict` 失败），别人浏览器下载后会被 Gatekeeper 报「已损坏，无法打开」，且系统设置里不出现「仍要打开」，只能手动 `xattr`。配好整包签名后，第三方首次打开会走「无法验证开发者 → 系统设置 → 仍要打开」的正规放行流程，之后永久放行。
- **`hardenedRuntime: false`**——Tauri 默认开启 hardened runtime；未公证的 ad-hoc 包开它没有收益，反而要求 Apple Events（听写用 `osascript` 驱动 System Events）配 `com.apple.security.automation.apple-events` 等 entitlements，且会收紧运行期限制。走路线 B 公证时再按需开启并补 entitlements。

`scripts/release.mjs` 会对 `Note.app` 跑 `codesign --verify --deep --strict`，不通过直接拒绝发布；只报告签名类型，不伪造签名/公证。

| | 路线 A：ad-hoc 整包签名（默认，零成本） | 路线 B：Apple Developer ID（$99/年） |
|---|---|---|
| 现状 | 可直接发布，文档写明放行步骤 | 需要在 `tauri.conf.json` 的 `bundle.macOS` 配置 `signingIdentity` 与公证凭据 |
| 用户体验 | 首次打开需在「系统设置 → 隐私与安全性」手动「仍要打开」一次 | 双击即开，无警告 |
| 自动更新 | 已支持应用内更新（独立 minisign 公钥校验更新包；更新包不经浏览器、不带隔离属性，替换后直接启动；应用本身仍是 ad-hoc） | 应用已签名时建议在发布前确认 `spctl` 通过 |
| 适用 | 个人/小圈子/BYOC 自用 | 面向普通用户分发 |

选路线 B 时要做的事（现在不做，等拍板）：

1. 在 `apps/desktop/src-tauri/tauri.conf.json` 把 `bundle.macOS.signingIdentity` 改为 Developer ID 证书名，并配置 `hardenedRuntime` 相关项；
2. 构建环境设置 `APPLE_CERTIFICATE` / `APPLE_CERTIFICATE_PASSWORD` / `APPLE_SIGNING_IDENTITY` / `APPLE_ID` / `APPLE_PASSWORD` / `APPLE_TEAM_ID`（Tauri 文档的 macOS 公证环境变量）；
3. 在 `scripts/release.mjs` 里增加 `xcrun notarytool submit --wait` 与 `xcrun stapler staple` 步骤；
4. 用 `spctl -a -vvv -t install target/release/bundle/macos/Note.app` 验收。

## Web 静态资源版本与 426 联动

- 构建产物带内容哈希（`assets/index-<hash>.js`），`apps/web/public/_headers` 设置：`/assets/*` 长期 immutable 缓存，`/index.html` 与 `/version.json` 不缓存。
- 每个新版本重新部署 Worker 静态资源即可；旧页面刷新后拿到新 `index.html` 与新哈希资源。
- 当 Worker 的 `PROTOCOL` 升级导致旧客户端不兼容时，接口返回 `426 protocol_unsupported`；客户端在「设置 → 同步」显示「版本太旧」并提供「重新加载」按钮（桌面端重新加载界面，Web 端刷新拿新资源）。
- `GET /api/v1/health` 现在返回 `version`，设置 → 同步 → 服务器状态会显示服务端版本，便于核对两端是否一致。
- Web 回滚：`pnpm selfhost:upgrade` 走迁移前占位时会打印 D1 Time Travel 回滚命令；Worker 版本回滚可在 Cloudflare 控制台 Deployments 里回退到上一版本（数据库迁移只增不删，回退代码通常安全；若迁移不向后兼容，先按 `selfhost:upgrade` 的输出恢复 D1）。

## 应用内更新（macOS，Tauri updater）

已接入 `tauri-plugin-updater`（ADR-0019，M25-01 / M33-01 增补）：**启动应用自动检查更新 → 顶栏右侧出现「有新版本」按钮，点击展开面板下载并校验签名、原地替换 `.app` → 按钮变为「重启更新」，立即重启即更新**（关闭面板后下载在后台继续，按钮显示百分比）；设置 → 关于里也可以手动「检查更新 / 下载并更新 / 重启以更新」。前端不引入 `@tauri-apps/plugin-updater`，只通过 Rust 命令 `update_check` / `update_download` / `update_cancel` / `update_restart`、进度事件 `note://update-progress`（`{downloaded, total, stage: "downloading" | "installing"}`）与错误结构 `{code, detail}` 交互。

- **更新源**：`plugins.updater.endpoints` 指向 `https://github.com/iamnowhere001/note/releases/latest/download/latest.json`（GitHub Release 的 Latest 正式版）。`latest.json` 里 `platforms.darwin-aarch64`（Apple Silicon；Intel 为 `darwin-x86_64`）的 `url` 指向同一 Release 的 `Note.app.tar.gz`，`signature` 为 `.sig` 内容。
- **更新说明**：`scripts/release.mjs` 生成 `latest.json` 时用 `manifestNotes()` 取 `CHANGELOG.md` 中 `## [x.y.z]` 版本段作为 `notes`（缺失或空白回退 `Note vX`）；顶栏更新按钮弹出的更新面板与设置 › 关于会按 `### Added/Changed/Fixed` 等小标题分组展示（面板内可滚动；关于页默认示 3 条、可展开）。
- **签名密钥**：minisign 密钥对，私钥在发布机 `~/.tauri/note.key`（**不要提交进仓库**；CI 用 `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secret），公钥已写在 `tauri.conf.json > plugins.updater.pubkey`。`pnpm desktop:release` 默认读取 `~/.tauri/note.key`（或外部 `TAURI_SIGNING_PRIVATE_KEY`），缺失会直接报错并给出生成命令。
- **首次生成密钥**（只需一次；已生成则跳过）：`pnpm --filter @note/desktop exec tauri signer generate -w ~/.tauri/note.key --ci`，把 `~/.tauri/note.key.pub` 内容填进 `plugins.updater.pubkey`。丢失私钥将无法再签发可被旧版本接受的更新。
- **发布步骤**：`pnpm release <版本>` 已包含 `desktop` 与 `publish` 阶段（构建 → 上传 GitHub Release 并设为 Latest）；只补发桌面端时用 `pnpm desktop:release --publish`。等价的手动命令（脚本输出也会打印）：
  ```bash
  gh release create v<version> --title "Note v<version>" --latest --notes-file target/release/bundle/RELEASE_NOTES.md
  gh release upload v<version> \
    target/release/bundle/dmg/Note_<version>_<arch>.dmg target/release/bundle/SHA256SUMS.txt \
    target/release/bundle/macos/Note.app.tar.gz target/release/bundle/macos/Note.app.tar.gz.sig \
    target/release/bundle/latest.json --clobber
  ```
- **安全**：更新包必须通过内置公钥的 minisign 签名校验才会安装；`requireSignedVersion=true` 要求签名注释里的版本与 `latest.json` 声明的版本一致（防降级重放）；`latest.json` 经 HTTPS 获取，只决定版本号与下载地址，伪造的更新包过不了签名校验。
- **权限与数据**：应用在 `/Applications` 且当前用户无写权限时，macOS 会弹出系统授权框请求管理员密码来替换 `.app`；更新只替换应用包，`~/Library/Application Support/com.note.desktop` 下的本地库与窗口状态不受影响（数据库迁移随新版本向后兼容，旧库不会回退）。
- **下载与节奏**：`update_check` 把查到的更新会话缓存，`update_download` 复用该结果（无缓存才补查；已是最新返回 `upToDate` 不会假装成功）；同一时间只允许一个下载任务（并发返回 `busy`）。检查超时 15s（连接 15s / 读 30s），下载不设总超时。下载阶段可「取消下载」或「后台下载」；进度事件已知总长每 1% 推送一次、未知总长每 256KB 一次。下载完成进入安装阶段（不可取消，可能弹管理员授权框）。
- **节奏与确认**：启动 1.2s 后静默检查一次，回前台或每 4h 按上次检查时间节流复查；重启更新前先落盘窗口几何。安装成功后记录 `note.update.pending`，下次启动看到新版本号时弹一次「已更新到 vX…」确认，可展开本次更新内容。
- **失败处理**：错误按 `code` 分类（`network` / `unsupported` / `signature` / `permission` / `disk` / `busy` / `install` / `unknown`）给出中文处理建议，横幅与关于页都可重试，不影响继续记录与同步；启动时检查失败静默，不打扰（设置 → 关于里显示「暂时无法检查更新」与重试）。
- **验收**：用旧版本启动（或临时把 `NOTE_VERSION` 调低）能发现新版本、显示进度、完成后提示重启；重启后版本号变为新版本；失败路径不影响现有数据。

## 发布前检查清单

以下除最后两项外都已由 `pnpm release <版本>` 自动完成（`--dry-run` 可提前核对）：

- [x] 版本号五处一致（`bump` 自动同步；`desktop:release` 再校验一次）
- [x] `pnpm verify` 全绿（`verify` 阶段：守卫 → 并行测试/构建 → 预算）
- [ ] `pnpm test:e2e` 通过（默认包含在 `pnpm release` 的 e2e 阶段；也可 `pnpm verify:full` 单独跑）
- [x] 若改了 Web/Worker/迁移：`bundle` 阶段复用 dist 重新生成并提交 `deploy/`
- [x] 桌面端：`desktop` 阶段产出 dmg + `SHA256SUMS.txt` + `latest.json` + `Note.app.tar.gz(.sig)`，记录签名状态
- [x] 上传到 GitHub Release 并设为 Latest 正式版（`publish` 阶段，幂等；上传后回查 5 个产物齐全且为 Latest）
- [x] `CHANGELOG.md` Unreleased 归档为 `[x.y.z] - 日期`（本地日期）、`README.md` 下载安装段更新（`bump` 阶段）
- [ ] 若改了协议/schema：ADR + `PROTOCOL` 升版 + 旧客户端 426 提示验证（人工确认，脚本不代劳）
- [x] 自部署实例升级后 `pnpm selfhost:doctor` 通过（本机已配置时 `deploy` 阶段自动 `selfhost:upgrade --reuse-dist` 并接着跑 `selfhost:doctor`；首次/单独升级仍手动跑）