# 发布与更新

何时读我：打桌面安装包、发 Web 新版本、处理客户端协议不兼容或准备上自动更新前。应用内更新机制与 macOS 签名/公证路线见 [`release-app-update.md`](release-app-update.md)。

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

阶段（按顺序执行；`e2e` 与 `desktop` 同时启用时并发执行，每步打印耗时；失败提示 `--from <阶段>` 续跑）：

| 阶段 | 做什么 | 对应手动命令 |
|---|---|---|
| `preflight` | 工作区干净、分支为 `main`、tag 不存在、本地不落后/分叉于 `origin/main`、updater 私钥存在、gh 凭据可用（环境变量 / `gh auth status` / macOS 钥匙串）、HEAD 的 `ci.yml` 结论须 `success`（本地领先 origin 时只提示、`--allow-red-ci` 可放行，见下）、本机配置了自部署时 wrangler 已登录 | — |
| `bump` | 五处版本号同步（含 `Cargo.lock`）+ `CHANGELOG.md` 的 Unreleased 归档为 `[x.y.z] - 日期` 并保留空 Unreleased + `README.md`「下载安装」段更新 | 手工改 8 个文件 |
| `verify` | 并行质量门（守卫 → 并行测试/构建 → 覆盖率与预算；含桌面壳 `test:desktop`） | `pnpm verify` |
| `e2e` | 默认包含（`--no-e2e` 跳过）：Playwright 全量 E2E（关键路径 / 无障碍 / 视觉快照）；用生产构建产物 + `vite preview`，默认多 worker（`E2E_WORKERS` 可覆盖）；与 `desktop` 并发 | `pnpm test:e2e` |
| `desktop` | `tauri build`（复用 turbo 缓存的 Web 构建）→ `SHA256SUMS.txt` / `latest.json` / `Note.app.tar.gz(.sig)`；与 `e2e` 并发 | `pnpm desktop:release` |
| `bundle` | 复用已构建的 `apps/web/dist` 重新生成 `deploy/`（校验 `dist/version.json` 与版本一致） | `pnpm selfhost:bundle --reuse-dist` |
| `commit` | `chore(release): v<version>` 提交（版本文件 + CHANGELOG + README + `deploy/`）+ 附注 tag `v<version>` | `git commit` + `git tag -a` |
| `publish` | `git push` 分支与 tag + 创建**草稿** Release（`--draft`，不公开、不设 Latest）+ 上传 macOS 5 个产物 + 回查草稿资产齐全（幂等：草稿复用、正式已发布则跳过上传） | `gh release create --draft` + `gh release upload` |
| `windows` | 触发 `windows-desktop.yml`（`tag=v<version>`、`upload_to_release=true`）并等待（默认最长 20 分钟，`--windows-timeout <分钟>` 可调）；复用同 tag 进行中的运行，成功且产物齐则跳过，失败/缺产物时重发；完成后回查 Release 双平台资产 | Actions → Windows desktop build（Run workflow） |
| `promote` | 核对 8 个产物（macOS 5 + Windows 3 独占，`latest.json` 共用）+ 尝试下载 `latest.json` 校验 `darwin-aarch64` / `windows-x86_64` 与版本一致 → `gh release edit --draft=false --latest` → 回查 Latest 与资产 | `gh release edit v<version> --draft=false --latest` |
| `deploy` | 推送 `deploy/` 到 `note-deploy`；本机已配置自部署（`wrangler.selfhost.toml` + `.env.selfhost`）时顺带 `selfhost:upgrade --reuse-dist`，随后跑 `selfhost:doctor` 自检 | `pnpm selfhost:publish`（+ `pnpm selfhost:upgrade` + `pnpm selfhost:doctor`） |

`e2e` 与 `desktop` 互不依赖（都只依赖 `verify` 产出的 `apps/web/dist` 与 `bump` 后的版本文件）：同时启用时并发跑，任一失败都不会进入 `bundle` / `commit` / 后续阶段。`publish` → `windows` → `promote` 串行：**草稿 Release 不设 Latest，用户与更新器看不到**；任何一步失败都停在草稿，线上仍是上一正式版。`--skip publish` 连带跳过 `windows` 与 `promote`，`--skip windows` 连带跳过 `promote`（日志会说明）。

CI 门禁：`preflight` 用 `gh run list --workflow ci.yml --commit <HEAD>` 检查 HEAD 的 CI 结论，非 `success` 拒绝正式发版（`--allow-red-ci` 明确跳过；`--dry-run` 只告警）。本地领先 origin 时 HEAD 还没有 CI 记录，只提示，push 后 CI 对发布提交运行。

**网络代理与重试**：发版脚本启动时自动探测网络代理——优先 `HTTPS_PROXY`/`HTTP_PROXY`（大小写均可），否则读取 macOS 系统代理（`scutil --proxy`）——注入 `git` / `gh` / `wrangler` / `curl` 子进程；`NO_PROXY` 始终含 `localhost,127.0.0.1,::1`，本地预览与 E2E 不受影响。所有网络调用带超时，`git push`、`gh api` / 幂等写、`wrangler` 调用与健康检查遇到 curl 28/52/408、HTTP 5xx、连接中断等瞬时失败会按退避自动重试（404 / 逻辑错误不重试）。启动日志会打印识别到的代理来源；失败退出同样回显各阶段耗时与失败阶段。若仍不稳，可显式 `export HTTPS_PROXY=http://127.0.0.1:7890` 后再执行。

常用选项：

```bash
pnpm release --from verify         # 续跑：bump 已改盘，修复后从 verify 继续（版本取 package.json 当前值）
pnpm release --from publish        # 续跑：产物已生成，只补推送、草稿 Release 与 macOS 上传（幂等）
pnpm release --from windows        # 续跑：草稿已建，等待/重新触发 Windows 构建并继续 promote/deploy
pnpm release --from promote        # 续跑：双平台产物齐了，只做核对与转正（幂等）
pnpm release minor --skip publish,deploy   # 只做本地发布（commit + tag + 桌面产物），不推远端
pnpm release minor --skip desktop          # 只发 Web / 部署包（不构建桌面端）
pnpm release minor --reuse-bundle          # 复用已有 target/release/bundle 产物（--skip-build）
pnpm release minor --notes-file notes.md   # 自定义 GitHub Release 说明（默认取 CHANGELOG 该版本段）
pnpm release minor --windows-timeout 40    # Windows 构建等待上限（分钟，默认 20）
```

发版前唯一要人工确认的：`CHANGELOG.md` 的 Unreleased 已写好本次变更（`pnpm close-card` 会自动追加）、`gh` 凭据可用、`~/.tauri/note.key` 存在（首次生成见 [`release-app-update.md`](release-app-update.md)）、HEAD 的 CI 为绿。`pnpm release --dry-run` 会一次性把这些检查结果显示出来。

**GitHub 凭据来源（按顺序）**：环境变量 `GH_TOKEN` / `GITHUB_TOKEN` → `gh auth status` 已登录 → macOS 钥匙串。钥匙串读取由 `scripts/gh-auth.mjs` 完成，依次尝试 service `GitHub - https://api.github.com` 与 `gh:github.com`（`security find-generic-password -s <service> -w`），命中后仅注入当前发布进程的 `GH_TOKEN`，不会写入仓库或打印 token。可用下面的命令存入钥匙串：

```bash
security add-generic-password -s "GitHub - https://api.github.com" -a <GitHub 账号> -w "<token>"
```

## 桌面端发布（`pnpm desktop:release`）

```bash
pnpm desktop:release                    # 校验版本一致 → tauri build（带 updater 签名）→ 检查签名 → SHA256SUMS.txt + latest.json
pnpm desktop:release --skip-build       # 复用已有 target/release/bundle 产物重新算校验和与 latest.json
pnpm desktop:release --publish --draft  # 创建/更新草稿 Release 并上传产物（--draft 不公开；不带 --draft 则直接设 Latest）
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

Windows 安装包只能在 Windows 上构建（Tauri 不支持从 macOS 交叉编译）；由 `.github/workflows/windows-desktop.yml` 在 `windows-latest` 上完成，更新包用同一把 minisign 私钥签名、由现有 `plugins.updater.pubkey` 校验。

前置（一次性）：在 GitHub 仓库 `Settings → Secrets and variables → Actions` 配置 `TAURI_SIGNING_PRIVATE_KEY`（`~/.tauri/note.key` 的内容）与 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`（密钥有口令时）。缺 `TAURI_SIGNING_PRIVATE_KEY` 时 workflow 第二步直接失败，不浪费一次构建。

触发方式（**只保留 `workflow_dispatch`**，不再由 `release: published` 自动触发——避免“先发只有 macOS 的半成品 Release、Windows 异步补传”的 36 分钟空窗）：

| 触发 | 行为 |
|---|---|
| `pnpm release` 的 `windows` 阶段（自动） | `gh workflow run windows-desktop.yml --ref v<version> -f tag=v<version> -f upload_to_release=true`：构建 → 上传产物到**同名草稿 Release** → 合并 `latest.json`（保留 macOS 条目与 `notes` / `pub_date`）→ 作业内 `windows-release.mjs verify` 下载合并后的 `latest.json` 强制校验双平台 → 终检 8 个资产 |
| `workflow_dispatch`（Actions → Windows desktop build → Run workflow） | 手动填 `tag`（留空取当前 ref）与 `upload_to_release`；不勾只产 workflow artifact（`note-windows-<tag>`：安装包、更新包签名 `.exe.sig`、校验和、清单片段），**不触碰 GitHub Release** |

产物（Windows 构建机 `target/release/bundle/`，不入库）：

- `nsis/Note_<version>_x64-setup.exe`（NSIS 安装包，`bundle.windows.nsis.installMode = currentUser`：装到用户目录、免管理员权限，应用内更新免 UAC）
- `nsis/Note_<version>_x64-setup.exe.sig`（Tauri 2 以 NSIS 安装包本身作为应用内更新包，签名为 minisign `.exe.sig`；`plugins.updater.windows.installMode = quiet` 静默安装）
- `windows/SHA256SUMS-windows.txt`（安装包 / 更新包 / 签名的 SHA-256）
- `windows/latest-windows.json`（Windows 更新清单片段，`platforms.windows-x86_64`）

本地可验证的链路（macOS 上，不联网、不发布）：

```bash
pnpm test:release                     # 纯函数 + CLI 端到端单测（prepare / merge / chain / publish 计划 / verify / 双平台核对）
# 演练全链路：真实 latest.json 合并 + prepare 落盘，publish 只打印计划（不调 gh、不联网）：
pnpm desktop:release:win chain --bundle-dir <bundle-dir> --existing <已有 latest.json> --out <out-dir>
# 只打印计划（不写盘、不依赖产物）：
pnpm desktop:release:win chain --dry-run --bundle-dir <bundle-dir> --existing <已有 latest.json>
# 真实上传 / 校验草稿清单（CI 或本地 gh 已登录时）：
pnpm desktop:release:win publish --bundle-dir target/release/bundle --version <x.y.z> --tag v<x.y.z>
pnpm desktop:release:win verify --version <x.y.z> --tag v<x.y.z>
```

README 的「下载安装（macOS / Windows · v…）」段与顶部下载入口由 `pnpm release` 经 `scripts/release-lib.mjs` 自动重写为双平台版本（文件名、校验命令与 SmartScreen 说明）；发版时无需手改。

`publish` 顺序：先上传安装包 / 更新包 / 签名 / 校验和，最后覆盖上传合并后的 `latest.json`；上传前校验合并清单含双平台且版本一致（不一致直接失败，不写清单）。Release 必须由 macOS `publish` 阶段先建好草稿且版本一致。

分发说明（无开发者账号）：安装包为未签名的 NSIS `.exe`，首次运行会被 SmartScreen 提示「Windows 已保护你的电脑」——点「更多信息 → 仍要运行」即可（对应 macOS 的 Gatekeeper 放行）。应用内更新校验的是 Tauri updater 的 minisign 签名，不依赖 Authenticode 代码签名证书；无需微软开发者账号。系统要求 Windows 10 及以上 x64（ARM 设备经 x64 模拟运行；WebView2 运行时由 NSIS bootstrapper 按需安装，Win11 自带）。

Windows 运行时行为（M103-02 / ADR-0059）：单实例由 `tauri-plugin-single-instance` 保证，重复启动或打开 `note://` 深链都复用已运行实例；导出 / 备份写入系统 Downloads（重定向时跟随已知文件夹，缺失回退用户目录），导出的成功提示可在资源管理器中定位；菜单为 文件/编辑/视图/窗口，托盘用彩色应用图标（左键打开主窗口、右键菜单）；语音便签与系统 Toast 通知不提供（每日回顾提醒以应用内轻提示呈现），`note://` 协议与更新安装依赖 NSIS 安装包完成注册与替换。

## 发布后验收与失败语义

- **自动核对**：`publish` 回查草稿含 macOS 5 个产物；Windows 作业内 `windows-release.mjs verify` 校验合并后的 `latest.json` 同时含 `darwin-aarch64` 与 `windows-x86_64` 且版本一致；`promote` 再核对 8 个产物与 `latest.json`（本机网络取不到资产时告警、以作业内校验为准），转正后回查 `/releases/latest` 指向该 tag 且资产齐全。
- **失败停在草稿**：草稿不设 Latest，更新器只读 `releases/latest/download/latest.json`，因此 `windows` 超时/失败或 `promote` 报错都不会影响线上用户；草稿可留在 GitHub 上稍后续跑或手动删除。
- **续跑**：`publish` 失败/中断 → `pnpm release --from publish`（草稿已存在则复用，不覆盖已合并清单；若 Release 已正式发布则跳过上传）；`windows` 超时/失败 → `pnpm release --from windows`（复用进行中的运行，已失败则重新触发；旧 run 日志用 `gh run view <id> --log-failed`）；`promote` 失败 → `pnpm release --from promote`（幂等）。
- **人工复核**：`gh release view v<version>` 应显示 Latest 且含 8 个资产；`gh api repos/iamnowhere001/note/releases/latest --jq .tag_name` 应为 `v<version>`。
- **自部署版本判等**：`pnpm selfhost:doctor` 现在比对服务端 `/api/v1/health` 的 `version` 与仓库 `package.json`：不一致直接失败并提示重跑 `selfhost:upgrade`（旧版 Worker 不返回 version 时告警）。

## Web 静态资源版本与 426 联动

- 构建产物带内容哈希（`assets/index-<hash>.js`），`apps/web/public/_headers` 设置：`/assets/*` 长期 immutable 缓存，`/index.html` 与 `/version.json` 不缓存。
- 每个新版本重新部署 Worker 静态资源即可；旧页面刷新后拿到新 `index.html` 与新哈希资源。
- 当 Worker 的 `PROTOCOL` 升级导致旧客户端不兼容时，接口返回 `426 protocol_unsupported`；客户端在「设置 → 同步」显示「版本太旧」并提供「重新加载」按钮（桌面端重新加载界面，Web 端刷新拿新资源）。
- `GET /api/v1/health` 返回 `version`，设置 → 同步 → 服务器状态会显示服务端版本，便于核对两端是否一致。
- Web 回滚：`pnpm selfhost:upgrade` 走迁移前占位时会打印 D1 Time Travel 回滚命令；Worker 版本回滚可在 Cloudflare 控制台 Deployments 里回退到上一版本（数据库迁移只增不删，回退代码通常安全；若迁移不向后兼容，先按 `selfhost:upgrade` 的输出恢复 D1）。

## 发布前检查清单

以下除人工确认项外都已由 `pnpm release <版本>` 自动完成（`--dry-run` 可提前核对）：

- [x] 版本号五处一致（`bump` 自动同步；`desktop:release` 再校验一次）
- [x] HEAD 的 CI 为绿（`preflight` 检查 `ci.yml` 结论，非 success 拒绝；`--allow-red-ci` 仅用于明确跳过）
- [x] `pnpm verify` 全绿（`verify` 阶段：守卫 → 并行测试/构建 → 预算；含桌面壳）
- [ ] `pnpm test:e2e` 通过（默认包含在 `pnpm release` 的 e2e 阶段；也可 `pnpm verify:full` 单独跑）
- [x] 若改了 Web/Worker/迁移：`bundle` 阶段复用 dist 重新生成并提交 `deploy/`
- [x] 桌面端：`desktop` 阶段产出 dmg + `SHA256SUMS.txt` + `latest.json` + `Note.app.tar.gz(.sig)`，记录签名状态
- [x] macOS 产物先上传到草稿 Release（`publish` 阶段，未公开）；Windows 构建补齐双平台产物（`windows` 阶段）
- [x] 双平台 8 个产物 + `latest.json` 双平台核验通过后转正为 Latest（`promote` 阶段，幂等）
- [x] `CHANGELOG.md` Unreleased 归档为 `[x.y.z] - 日期`（本地日期）、`README.md` 下载安装段更新（`bump` 阶段）
- [ ] 若改了协议/schema：ADR + `PROTOCOL` 升版 + 旧客户端 426 提示验证（人工确认，脚本不代劳）
- [x] 自部署实例升级后 `pnpm selfhost:doctor` 通过且服务端版本与仓库一致（本机已配置时 `deploy` 阶段自动执行）