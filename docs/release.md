# 发布与更新

何时读我：打桌面安装包、发 Web 新版本、处理客户端协议不兼容或准备上自动更新前。应用内更新机制与 macOS 签名/公证路线见 [`release-app-update.md`](release-app-update.md)。（最近复核：2027-01）

## 版本号规则

同一版本号必须同时存在于八处（`pnpm release` 自动同步并校验；`pnpm desktop:release` 也会校验桌面几处与 Worker）：

| 位置 | 作用 |
|---|---|
| `package.json` | Web 构建注入 `__NOTE_VERSION__` 与 `dist/version.json`；根包版本 |
| `apps/desktop/package.json` | 桌面包版本 |
| `apps/desktop/src-tauri/tauri.conf.json` | 安装包版本（Tauri 原始 dmg `Note_<version>_<arch>.dmg`，发布时暂存为 `note-<version>-macos-<arch>.dmg`） |
| `apps/desktop/src-tauri/Cargo.toml`（+ `Cargo.lock` 的 `note-desktop`） | Rust crate 版本；提前同步 lock，避免构建后才弄脏工作区 |
| `apps/mobile/package.json` | Android 移动壳包版本 |
| `apps/mobile/src-tauri/tauri.conf.json` | Android 安装包 `versionName`（Tauri CLI 由此生成 `tauri.android.versionCode`，规则见下） |
| `apps/mobile/src-tauri/Cargo.toml`（+ `Cargo.lock` 的 `note-mobile`） | 移动壳 Rust crate 版本 |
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
| `preflight` | 工作区干净、分支为 `main`、tag 不存在、本地不落后/分叉于 `origin/main`、updater 私钥存在、gh 凭据可用（环境变量 / `gh auth status` / macOS 钥匙串）、HEAD 的 `ci.yml` 任一运行 `success` 即通过（仍在运行则等待，见下）、本机配置了自部署时 wrangler 已登录 | — |
| `bump` | 八处版本号同步（含桌面 / Android 的 `Cargo.lock`）+ `CHANGELOG.md` 的 Unreleased 归档为 `[x.y.z] - 日期` 并保留空 Unreleased + `README.md` / `README_EN.md`「下载安装」段更新（新增 Android 小米 / HyperOS 指引） | 手工改 11 个文件 |
| `verify` | 并行质量门（守卫 → 并行测试/构建 → 覆盖率与预算；含桌面壳 `test:desktop`） | `pnpm verify` |
| `e2e` | 默认包含（`--no-e2e` 跳过）：Playwright 全量 E2E（关键路径 / 无障碍 / 视觉快照）；用生产构建产物 + `vite preview`，默认多 worker（`E2E_WORKERS` 可覆盖）；与 `desktop` 并发 | `pnpm test:e2e` |
| `desktop` | `tauri build`（复用 turbo 缓存的 Web 构建）→ 按规范名暂存 `note-<v>-macos-<arch>.{dmg,dmg.sha256,app.tar.gz,app.tar.gz.sha256,app.tar.gz.sig}` + `latest.json`；与 `e2e` 并发 | `pnpm desktop:release` |
| `bundle` | 复用已构建的 `apps/web/dist` 重新生成 `deploy/`（校验 `dist/version.json` 与版本一致） | `pnpm selfhost:bundle --reuse-dist` |
| `commit` | `chore(release): v<version>` 提交（版本文件 + CHANGELOG + README.md / README_EN.md + `deploy/`）+ 附注 tag `v<version>` | `git commit` + `git tag -a` |
| `publish` | `git push --atomic` 一次推送分支与 tag + 创建**草稿** Release（`--draft`，不公开、不设 Latest；说明为「## 中文 + ## English」双语，校验 `release-notes/v<version>.en.md`）+ 上传 macOS 6 个产物 + 回查草稿资产齐全（幂等：草稿复用、正式已发布则跳过上传） | `gh release create --draft` + `gh release upload` |
| `windows` | 触发 `windows-desktop.yml`（`tag=v<version>`、`upload_to_release=true`）并等待（默认最长 20 分钟，`--windows-timeout <分钟>` 可调）；复用同 tag 进行中的运行，成功且产物齐则跳过，失败/缺产物时重发；完成后回查 Release 双平台资产 | Actions → Windows desktop build（Run workflow） |
| `android` | 触发 `android.yml`（`tag=v<version>`、`build_type=release`、`upload_to_release=true`）并等待（默认最长 30 分钟，`--android-timeout <分钟>` 可调）；复用同 tag 进行中的运行，成功且三平台产物齐则跳过，失败/缺产物时重发；完成后回查 Release（含 Android 2 个资产） | Actions → Android build（Run workflow） |
| `promote` | 核对 11 个产物（macOS 6 + Windows 3 独占 + Android 2 独占：`Note_<v>_arm64-v8a.apk`、`SHA256SUMS.txt`）+ 尝试下载 `latest.json` 校验 `darwin-aarch64` / `windows-x86_64` 版本一致且 url 指向规范更新包名 → `gh release edit --draft=false --latest` → 回查 Latest 与资产 | `gh release edit v<version> --draft=false --latest` |
| `deploy` | 推送 `deploy/` 到 `note-deploy`；本机已配置自部署（`wrangler.selfhost.toml` + `.env.selfhost`）时顺带 `selfhost:upgrade --reuse-dist`，随后跑 `selfhost:doctor` 自检 | `pnpm selfhost:publish`（+ `pnpm selfhost:upgrade` + `pnpm selfhost:doctor`） |

`e2e` 与 `desktop` 互不依赖（都只依赖 `verify` 产出的 `apps/web/dist` 与 `bump` 后的版本文件）：同时启用时并发跑，任一失败都不会进入 `bundle` / `commit` / 后续阶段。`publish` → `windows` → `android` → `promote` 串行：**草稿 Release 不设 Latest，用户与更新器看不到**；任何一步失败都停在草稿，线上仍是上一正式版。`--skip publish` 连带跳过 `windows`、`android` 与 `promote`，`--skip windows` / `--skip android` 连带跳过 `promote`（日志会说明）。

CI 门禁：`preflight` 用 `gh run list --workflow ci.yml --commit <HEAD>` 查询同一 HEAD 的全部运行（最多 10 条）：任一 `success` 通过；否则只要还有运行未完成，每 10 秒轮询等待（默认最多 180 秒，`--ci-wait <秒>` 可调，0 关闭等待）；都失败才拒绝正式发版（`--allow-red-ci` 明确跳过；`--dry-run` 只告警不等待）。本地领先 origin 时 HEAD 还没有 CI 记录，只提示，push 后 CI 对发布提交运行。资产清单与核对固定按发布目标 `arm64`（`MACOS_ASSET_ARCH`，不随运行机器架构变化），因此 Linux x64 CI 上也与发布产物一致。

**网络代理与重试**：发版脚本启动时自动探测网络代理——优先 `HTTPS_PROXY`/`HTTP_PROXY`（大小写均可），否则读取 macOS 系统代理（`scutil --proxy`）——注入 `git` / `gh` / `wrangler` / `curl` 子进程；`NO_PROXY` 始终含 `localhost,127.0.0.1,::1`，本地预览与 E2E 不受影响。所有网络调用带超时，`git push`、`gh api` / 幂等写、`wrangler` 调用与健康检查遇到 curl 28/52/408、HTTP 5xx、连接中断等瞬时失败会按退避自动重试（404 / 逻辑错误不重试）。启动日志会打印识别到的代理来源；失败退出同样回显各阶段耗时与失败阶段。若仍不稳，可显式 `export HTTPS_PROXY=http://127.0.0.1:7890` 后再执行。

常用选项：

```bash
pnpm release --from verify         # 续跑：bump 已改盘，修复后从 verify 继续（版本取 package.json 当前值）
pnpm release --from publish        # 续跑：产物已生成，只补推送、草稿 Release 与 macOS 上传（幂等）
pnpm release --from windows        # 续跑：草稿已建，等待/重新触发 Windows 构建并继续 android / promote / deploy
pnpm release --from android        # 续跑：等待/重新触发 Android 构建并继续 promote/deploy
pnpm release --from promote        # 续跑：三平台产物齐了，只做核对与转正（幂等）
pnpm release minor --skip publish,deploy   # 只做本地发布（commit + tag + 桌面产物），不推远端
pnpm release minor --skip desktop          # 只发 Web / 部署包（不构建桌面端）
pnpm release minor --reuse-bundle          # 复用已有 target/release/bundle 产物（--skip-build）
pnpm release minor --notes-file notes.md   # 整份覆盖 GitHub Release 说明（默认双语：中文取 CHANGELOG，英文取 release-notes/v<version>.en.md）
pnpm release minor --windows-timeout 40    # Windows 构建等待上限（分钟，默认 20）
pnpm release minor --android-timeout 45    # Android 构建等待上限（分钟，默认 30）
pnpm release minor --ci-wait 30            # CI 仍在运行时最多等 30 秒（默认 180；0 关闭等待）
```

发版前唯一要人工确认的：`CHANGELOG.md` 的 Unreleased 已写好本次变更（`pnpm close-card` 会自动追加）、英文发布说明 `release-notes/v<version>.en.md` 已按 CHANGELOG 条目逐条翻译、`gh` 凭据可用、`~/.tauri/note.key` 存在（首次生成见 [`release-app-update.md`](release-app-update.md)）、HEAD 的 CI 为绿。`pnpm release --dry-run` 会一次性把这些检查结果显示出来。

### GitHub Release 中英双语说明与发布资产

Release 正文固定为「`## 中文` + `## English`」两段列表：中文段直接取 `CHANGELOG.md` 该版本段的 `- ` 条目（去掉 `### Added` 小标题，`**主题**：说明` → `**主题** 说明`），英文段取仓库根 `release-notes/v<version>.en.md`（与中文条目逐条对应，每行 `- **Topic** description`，条数必须一致）。缺英文文件、非列表行或条数不一致时 `preflight` 拒绝正式发版（`--dry-run` 只告警），`publish` 写出 `target/release/bundle/RELEASE_NOTES.md`；`--notes-file` 可整份覆盖。

发布资产里 macOS / Windows 按 `note-<version>-<platform>-<arch>` 规范命名；Android 沿用 Tauri 的 `Note_<version>_arm64-v8a.apk` 与一份 `SHA256SUMS.txt`（个人自用、只出 arm64-v8a，不参与桌面更新器清单）。脚本把原始产物按规范名复制到暂存目录后上传（原名产物保留在本地）：

| 资产 | 来源 / 说明 |
|---|---|
| `note-<v>-macos-arm64.dmg` + `.dmg.sha256` | 安装包；sha256 文件可 `shasum -a 256 -c` 直接校验 |
| `note-<v>-macos-arm64.app.tar.gz` + `.sha256` + `.sig` | 应用内更新包、校验和、minisign 签名（签名内容同时写入 `latest.json`） |
| `note-<v>-windows-x64-setup.exe` + `.exe.sig` + `.exe.sha256` | NSIS 安装包（同时是更新包）、签名、校验和 |
| `Note_<v>_arm64-v8a.apk` + `SHA256SUMS.txt` | Android 签名安装包（arm64-v8a，Android 8+）与 SHA-256 校验文件（`sha256sum` 格式） |
| `latest.json` | 应用内更新清单：`darwin-aarch64` 指向规范更新包名，`windows-x86_64` 指向规范安装包名 |

**GitHub 凭据来源（按顺序）**：环境变量 `GH_TOKEN` / `GITHUB_TOKEN` → `gh auth status` 已登录 → macOS 钥匙串。钥匙串读取由 `scripts/gh-auth.mjs` 完成，依次尝试 service `GitHub - https://api.github.com` 与 `gh:github.com`（`security find-generic-password -s <service> -w`），命中后仅注入当前发布进程的 `GH_TOKEN`，不会写入仓库或打印 token。可用下面的命令存入钥匙串：

```bash
security add-generic-password -s "GitHub - https://api.github.com" -a <GitHub 账号> -w "<token>"
```

## 桌面端发布（`pnpm desktop:release`）

```bash
pnpm desktop:release                    # 校验版本一致 → tauri build（带 updater 签名）→ 检查签名 → 按规范名暂存产物 + .sha256 + latest.json
pnpm desktop:release --skip-build       # 复用已有 target/release/bundle 产物重新暂存、算校验和与 latest.json
pnpm desktop:release --publish --draft  # 创建/更新草稿 Release 并上传产物（--draft 不公开；不带 --draft 则直接设 Latest）
pnpm desktop:release --skip-build --publish --notes-file target/release/bundle/RELEASE_NOTES.md
pnpm desktop:release --dry-run          # 只打印计划
```

产物（均在仓库根 `target/`，已 gitignore）：

- Tauri 原始产物：`target/release/bundle/macos/Note.app`、`Note.app.tar.gz` + `.sig`、`dmg/Note_<version>_<arch>.dmg`
- 发布暂存目录 `target/release/bundle/release-assets/`（上传只取这里）：`note-<version>-macos-<arch>.dmg` + `.dmg.sha256`、`note-<version>-macos-<arch>.app.tar.gz` + `.sha256` + `.sig`、`latest.json`
- `target/release/bundle/latest.json`（应用内更新清单，字段 `version` / `pub_date` / `notes` / `platforms.darwin-<arch>.{signature,url}`；`url` 指向规范更新包名；`notes` 自动取 `CHANGELOG.md` 对应版本段，缺失时回退 `Note vX`，应用内按小标题分组展示更新内容）

校验与安装：

```bash
cd target/release/bundle/release-assets && shasum -a 256 -c note-<version>-macos-arm64.dmg.sha256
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
| `pnpm release` 的 `windows` 阶段（自动） | `gh workflow run windows-desktop.yml --ref v<version> -f tag=v<version> -f upload_to_release=true`：构建 → 上传产物到**同名草稿 Release** → 合并 `latest.json`（保留 macOS 条目与 `notes` / `pub_date`）→ 作业内 `windows-release.mjs verify` 下载合并后的 `latest.json` 强制校验双平台 → 终检 9 个资产 |
| `workflow_dispatch`（Actions → Windows desktop build → Run workflow） | 手动填 `tag`（留空取当前 ref）与 `upload_to_release`；不勾只产 workflow artifact（`note-windows-<tag>`：规范名安装包、`.exe.sig`、`.exe.sha256`、清单片段），**不触碰 GitHub Release** |

产物（Windows 构建机 `target/release/bundle/`，不入库）：

- 原始产物 `nsis/Note_<version>_x64-setup.exe`（NSIS 安装包，`bundle.windows.nsis.installMode = currentUser`：装到用户目录、免管理员权限，应用内更新免 UAC）与 `.exe.sig`（Tauri 2 以安装包本身作为应用内更新包，minisign 签名为 `.exe.sig`；`plugins.updater.windows.installMode = quiet` 静默安装）
- `prepare` 暂存到 `windows/`：`note-<version>-windows-x64-setup.exe`（副本）、`.exe.sig`、`.exe.sha256`（`<sha256>  <文件名>`，可 `shasum -a 256 -c` 校验）与 `latest-windows.json`（`platforms.windows-x86_64`，url 指向规范安装包名）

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

`README.md` 与 `README_EN.md` 的「下载安装 / Download」段及顶部下载入口由 `pnpm release` 经 `scripts/release-lib.mjs` 自动重写为双平台规范文件名、校验命令与 SmartScreen 说明；v0.2.2 及更早 Release 仍保留旧文件名（`Note_<v>_<arch>.dmg` / `SHA256SUMS*.txt`），不要改线上旧资产。

`publish` 顺序：先上传规范名安装包 / 签名 / `.sha256`（旧版 zip 为更新包 + 签名），最后覆盖上传合并后的 `latest.json`；上传前校验合并清单含双平台、版本一致且 url 指向规范更新包名（不一致直接失败，不写清单）。Release 必须由 macOS `publish` 阶段先建好草稿且版本一致。官网 `apps/site/scripts/sync-release.mjs` 按规范名挑 `.dmg` / `setup.exe` 与对应 `.sha256`。

分发说明（无开发者账号）：安装包为未签名的 NSIS `.exe`，首次运行会被 SmartScreen 提示「Windows 已保护你的电脑」——点「更多信息 → 仍要运行」即可（对应 macOS 的 Gatekeeper 放行）。应用内更新校验的是 Tauri updater 的 minisign 签名，不依赖 Authenticode 代码签名证书；无需微软开发者账号。系统要求 Windows 10 及以上 x64（ARM 设备经 x64 模拟运行；WebView2 运行时由 NSIS bootstrapper 按需安装，Win11 自带）。

Windows 运行时行为（M103-02 / ADR-0059）：单实例由 `tauri-plugin-single-instance` 保证，重复启动或打开 `note://` 深链都复用已运行实例；导出 / 备份写入系统 Downloads（重定向时跟随已知文件夹，缺失回退用户目录），导出的成功提示可在资源管理器中定位；菜单为 文件/编辑/视图/窗口，托盘用彩色应用图标（左键打开主窗口、右键菜单）；语音便签与系统 Toast 通知不提供（每日回顾提醒以应用内轻提示呈现），`note://` 协议与更新安装依赖 NSIS 安装包完成注册与替换。

## Android 客户端构建与发布（GitHub Actions）

Android 安装包只出 `arm64-v8a`（小米 / HyperOS，个人自用，不走应用商店），由 `.github/workflows/android.yml` 在 `ubuntu-latest` 上构建签名；产物除 Release 资产外还会留一份 workflow artifact（`note-android-release` / `note-android-debug`）。

**签名密钥（免费、一次生成、永久复用）**：

- 位置：`~/.tauri/note-android.jks`（keystore）与 `~/.tauri/note-android.properties`（`NOTE_ANDROID_KEYSTORE / NOTE_ANDROID_KEYSTORE_PASSWORD / NOTE_ANDROID_KEY_ALIAS / NOTE_ANDROID_KEY_PASSWORD`，壳文件 600 权限）。**两者都不进仓库、不入库**，与 macOS 的 `~/.tauri/note.key` 同级保管，并**离线备份一份**。
- 生成：`keytool -genkeypair -v -keystore ~/.tauri/note-android.jks -alias note -keyalg RSA -keysize 2048 -validity 10000`（别名 / 密码与 properties 一致）。
- **丢失后果**：keystore 丢失后新包签名不同，无法覆盖升级，只能卸载重装——本机数据随卸载丢失（自建服务器上的云端数据不受影响）。同一把 keystore 必须在每次发版复用。
- GitHub Secrets（`Settings → Secrets and variables → Actions`）：`ANDROID_KEYSTORE_BASE64`（`base64 -i ~/.tauri/note-android.jks | pbcopy`）、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`。缺任一项时 release 构建在解码步骤直接失败。

**versionCode 规则**：Tauri CLI 按 `major * 1_000_000 + minor * 1_000 + patch` 写入 `tauri.android.versionCode`（`0.2.3 → 2003`，`1.2.3 → 1002003`）；要求 `minor`、`patch < 1000`。版本号严格递增即 versionCode 严格递增，覆盖安装才会保留数据（必须 v2 及以上签名，Gradle 默认启用）。发版前可核对：`node scripts/android-release.mjs version-code --version <x.y.z>`；`verify-apk` 会把 APK 内实际 versionName / versionCode 与仓库版本对照。

**触发方式**：

| 触发 | 行为 |
|---|---|
| `pnpm release` 的 `android` 阶段（自动） | `gh workflow run android.yml --ref v<version> -f tag=v<version> -f build_type=release -f upload_to_release=true`：Secrets 解码签名 keystore → `tauri android build` → `stage` 暂存 `Note_<v>_arm64-v8a.apk` + `SHA256SUMS.txt` → `verify-apk` / `verify-assets` 自检 → `gh release upload --clobber` 追加到**同名草稿 Release** → 作业内回查 11 个资产 |
| `workflow_dispatch`（Actions → Android build → Run workflow） | 手动填 `tag` 与 `build_type`：`debug` 免签名、只产 workflow artifact；`release` 需四个 Secrets。不勾 `upload_to_release` 时**不触碰 GitHub Release**；勾选且填了 tag 时追加到既有 Release（不会新建 Release） |

**产物与自检**（`scripts/android-release.mjs`，纯函数在 `scripts/android-release-lib.mjs`，单测进 `pnpm test:release`）：

```bash
node scripts/android-release.mjs version-code --version 0.2.3       # 2003
node scripts/android-release.mjs stage --apk app-universal-release.apk --version 0.2.3 --out dist-apk
node scripts/android-release.mjs verify-assets --dir dist-apk --version 0.2.3
node scripts/android-release.mjs verify-apk --apk dist-apk/Note_0.2.3_arm64-v8a.apk --version 0.2.3 --sums dist-apk/SHA256SUMS.txt
```

`verify-apk` 用 `aapt2 dump badging` 与 `apksigner verify --verbose` 核对：包名 `com.note.mobile`、`versionName` 与仓库版本一致、`versionCode` 等于上式、含 `arm64-v8a` 原生库、有 `INTERNET` 与 `POST_NOTIFICATIONS` 权限、有 v2+ 签名方案，并比对 `SHA256SUMS.txt` 里记录的哈希。本地构建：`pnpm --filter @note/mobile run android:build`（先 `source ~/.tauri/note-android.properties`，JDK 17+、`ANDROID_HOME`、`NDK_HOME` 见 `apps/mobile/AGENTS.md`）。

**小米 / HyperOS 安装与升级**（README「下载安装 · Android」同步）：

1. 浏览器打开 Release 下载 `Note_<version>_arm64-v8a.apk` 与 `SHA256SUMS.txt`，核对哈希（`shasum -a 256 Note_<version>_arm64-v8a.apk`）；
2. 首次提示「禁止安装未知应用」→ 系统设置里给浏览器 / 文件管理授权「安装未知应用」；HyperOS 若开启「纯净模式」需先关闭或安装时选「仍要安装」，部分版本会二次确认「继续安装」；
3. 之后覆盖安装即可，数据保留（同签名 + 更高 versionCode）；若提示签名不一致或无法安装，说明 keystore 换过，只能卸载重装；
4. 通知提醒需允许通知；要在后台及时同步 / 到点提醒：设置 → 应用管理 → Note → 省电策略「无限制」、允许自启动（自愿，不强制）；
5. 同步与更新检查依赖系统网络可达 GitHub / 自建 Worker（可开系统 VPN，应用不内置代理）；应用内「检查更新」比对 GitHub 最新 Release，有新版本时顶部横幅与设置 › 关于出现「发现新版本」，点「去下载」用系统浏览器打开 Release 页面。

**失败与续跑**：Android 构建失败 / 超时同样停在草稿 Release（未公开、不设 Latest）；修复后 `pnpm release --from android` 复用或重跑 `android.yml`；`promote` 在缺任一 Android 资产时拒绝转正并提示 `--from android`。更早版本（≤ v0.2.3）的 Release 未包含 Android 资产，不补发（从下一个版本起 `promote` 要求 11 个产物齐全）。

## 发布后验收与失败语义

- **自动核对**：`publish` 回查草稿含 macOS 6 个产物；Windows 作业内 `windows-release.mjs verify` 校验合并后的 `latest.json` 同时含 `darwin-aarch64` 与 `windows-x86_64` 且版本、更新包名一致；Android 作业内 `android-release.mjs verify-apk` / `verify-assets` 校验签名、versionCode 与 SHA256；`promote` 再核对 11 个产物（含 `Note_<v>_arm64-v8a.apk`、`SHA256SUMS.txt`）与 `latest.json`（本机网络取不到资产时告警、以作业内校验为准），转正后回查 `/releases/latest` 指向该 tag 且资产齐全。
- **失败停在草稿**：草稿不设 Latest，更新器只读 `releases/latest/download/latest.json`，因此 `windows` / `android` 超时/失败或 `promote` 报错都不会影响线上用户；草稿可留在 GitHub 上稍后续跑或手动删除。
- **续跑**：`publish` 失败/中断 → `pnpm release --from publish`（草稿已存在则复用，不覆盖已合并清单；若 Release 已正式发布则跳过上传）；`windows` 超时/失败 → `pnpm release --from windows`（复用进行中的运行，已失败则重新触发；旧 run 日志用 `gh run view <id> --log-failed`）；`android` 超时/失败 → `pnpm release --from android`；`promote` 失败 → `pnpm release --from promote`（幂等）。
- **人工复核**：`gh release view v<version>` 应显示 Latest 且含 11 个资产，正文为「## 中文 / ## English」双语；`gh api repos/iamnowhere001/note/releases/latest --jq .tag_name` 应为 `v<version>`。
- **官网数据同步**：`promote` 完成后在仓库根运行 `pnpm --filter @note/site release:sync`（需要 GitHub API 可访问；只认规范命名资产，v0.3.0 起生效）更新 `apps/site/src/data/releases.json`，检查后提交推送。
- **自部署版本判等**：`pnpm selfhost:doctor` 现在比对服务端 `/api/v1/health` 的 `version` 与仓库 `package.json`：不一致直接失败并提示重跑 `selfhost:upgrade`（旧版 Worker 不返回 version 时告警）。

## Web 静态资源版本与 426 联动

- 构建产物带内容哈希（`assets/index-<hash>.js`），`apps/web/public/_headers` 设置：`/assets/*` 长期 immutable 缓存，`/index.html` 与 `/version.json` 不缓存。
- 每个新版本重新部署 Worker 静态资源即可；旧页面刷新后拿到新 `index.html` 与新哈希资源。
- 当 Worker 的 `PROTOCOL` 升级导致旧客户端不兼容时，接口返回 `426 protocol_unsupported`；客户端在「设置 → 同步」显示「版本太旧」并提供「重新加载」按钮（桌面端重新加载界面，Web 端刷新拿新资源）。
- `GET /api/v1/health` 返回 `version`，设置 → 同步 → 服务器状态会显示服务端版本，便于核对两端是否一致。
- Web 回滚：`pnpm selfhost:upgrade` 走迁移前占位时会打印 D1 Time Travel 回滚命令；Worker 版本回滚可在 Cloudflare 控制台 Deployments 里回退到上一版本（数据库迁移只增不删，回退代码通常安全；若迁移不向后兼容，先按 `selfhost:upgrade` 的输出恢复 D1）。

## 发布前检查清单

以下除人工确认项外都已由 `pnpm release <版本>` 自动完成（`--dry-run` 可提前核对）：

- [x] 版本号八处一致（`bump` 自动同步，含 Android 三文件与 `note-mobile` Cargo.lock；`desktop:release` 再校验桌面几处）
- [x] HEAD 的 CI 为绿（`preflight` 检查 `ci.yml` 结论，非 success 拒绝；`--allow-red-ci` 仅用于明确跳过）
- [x] `pnpm verify` 全绿（`verify` 阶段：守卫 → 并行测试/构建 → 预算；含桌面壳）
- [ ] `pnpm test:e2e` 通过（默认包含在 `pnpm release` 的 e2e 阶段；也可 `pnpm verify:full` 单独跑）
- [x] 若改了 Web/Worker/迁移：`bundle` 阶段复用 dist 重新生成并提交 `deploy/`
- [x] 桌面端：`desktop` 阶段暂存规范名 dmg（+ `.sha256`）+ 更新包（+ `.sha256` / `.sig`）+ `latest.json`，记录签名状态
- [x] macOS 产物先上传到草稿 Release（`publish` 阶段，未公开；正文为双语，英文来自 `release-notes/v<version>.en.md`）；Windows 构建补齐双平台产物（`windows` 阶段）
- [x] 三平台 11 个产物（macOS 6 + Windows 3 + Android 2）+ `latest.json` 双平台核验通过后转正为 Latest（`promote` 阶段，幂等）
- [x] Android：`android.yml` 签名构建并自检（versionCode 规则 / arm64-v8a / v2+ 签名 / SHA256SUMS）→ 产物追加到草稿 Release（`android` 阶段；首次发版前配好四个 Android Secrets）
- [x] `CHANGELOG.md` Unreleased 归档为 `[x.y.z] - 日期`（本地日期）、`README.md` / `README_EN.md` 下载安装段更新（`bump` 阶段）
- [ ] 若改了协议/schema：ADR + `PROTOCOL` 升版 + 旧客户端 426 提示验证（人工确认，脚本不代劳）
- [x] 自部署实例升级后 `pnpm selfhost:doctor` 通过且服务端版本与仓库一致（本机已配置时 `deploy` 阶段自动执行）