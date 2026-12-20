# 发布与更新

何时读我：打桌面安装包、发 Web 新版本、处理客户端协议不兼容或准备上自动更新前。

## 版本号规则

同一版本号必须同时存在于四处（`pnpm desktop:release` 会校验前三处与 Worker）：

| 位置 | 作用 |
|---|---|
| `package.json` | Web 构建注入 `__NOTE_VERSION__` 与 `dist/version.json`；根包版本 |
| `apps/desktop/package.json` | 桌面包版本 |
| `apps/desktop/src-tauri/tauri.conf.json` | 安装包版本（dmg 文件名 `Note_<version>_<arch>.dmg`） |
| `apps/worker/src/types.ts` 的 `APP_VERSION` | `GET /api/v1/health` 返回的 `version`（只增可选字段，旧客户端不受影响） |

规则：`0.x.y`（未到 1.0）；破坏性同步协议变更必须升 `PROTOCOL` 并让旧客户端得到 426（`docs/adr/` 先写 ADR）。
升级步骤：四处一起改 → `pnpm verify` → 发 Web/Worker（`pnpm selfhost:upgrade` 或 `deploy/` 重新部署）→ `pnpm desktop:release`。

## 桌面端发布（`pnpm desktop:release`）

```bash
pnpm desktop:release              # 校验版本一致 → tauri build（带 updater 签名）→ 检查签名 → SHA256SUMS.txt + latest.json
pnpm desktop:release --skip-build # 复用已有 target/release/bundle 产物重新算校验和与 latest.json
pnpm desktop:release --dry-run    # 只打印计划
```

产物（均在仓库根 `target/`，已 gitignore）：

- `target/release/bundle/macos/Note.app`
- `target/release/bundle/macos/Note.app.tar.gz` 与 `Note.app.tar.gz.sig`（应用内更新包与 minisign 签名）
- `target/release/bundle/dmg/Note_<version>_<arch>.dmg`
- `target/release/bundle/SHA256SUMS.txt`
- `target/release/bundle/latest.json`（应用内更新清单，字段 `version` / `pub_date` / `platforms.darwin-<arch>.{signature,url}`）

校验与安装：

```bash
cd target/release/bundle/dmg && shasum -a 256 -c ../SHA256SUMS.txt
# 把 Note.app 拖到「应用程序」后，若被 Gatekeeper 拦截：
xattr -dr com.apple.quarantine /Applications/Note.app
```

## 签名与公证：两条路线（**待拍板**）

当前仓库没有配置 Apple Developer 签名身份，`tauri build` 产出的是 **ad-hoc 签名、未公证** 的 `.app`/`.dmg`：本机/自己用没问题，发给别人首次打开需要在「系统设置 → 隐私与安全性」点「仍要打开」，或执行上面的 `xattr -dr com.apple.quarantine`。脚本只**报告**签名状态，不会伪造签名。

| | 路线 A：自签（默认，零成本） | 路线 B：Apple Developer ID（$99/年） |
|---|---|---|
| 现状 | 可直接发布，文档写明放行步骤 | 需要在 `tauri.conf.json` 的 `bundle.macOS` 配置 `signingIdentity` 与公证凭据 |
| 用户体验 | 首次打开需手动放行一次 | 双击即开，无警告 |
| 自动更新 | 已支持应用内更新（独立 minisign 公钥校验更新包；应用本身仍是 ad-hoc） | 应用已签名时建议在发布前确认 `spctl` 通过 |
| 适用 | 个人/小圈子/BYOC 自用 | 面向普通用户分发 |

选路线 B 时要做的事（现在不做，等拍板）：

1. 在 `apps/desktop/src-tauri/tauri.conf.json` 增加 `bundle.macOS.signingIdentity` 与 `hardenedRuntime` 相关配置；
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

已接入 `tauri-plugin-updater`（ADR-0019）：**启动应用自动检查更新 → 应用内下载并校验签名、原地替换 `.app` → 提示「立即重启」重启即更新**；设置 → 关于里也可以手动「检查更新 / 下载并更新 / 重启以更新」。前端不引入 `@tauri-apps/plugin-updater`，只通过 Rust 命令 `update_check` / `update_download` / `update_restart` 与进度事件 `note://update-progress` 交互。

- **更新源**：`plugins.updater.endpoints` 指向 `https://github.com/iamnowhere001/note/releases/latest/download/latest.json`（GitHub Release 的 Latest 正式版）。`latest.json` 里 `platforms.darwin-aarch64`（Apple Silicon；Intel 为 `darwin-x86_64`）的 `url` 指向同一 Release 的 `Note.app.tar.gz`，`signature` 为 `.sig` 内容。
- **签名密钥**：minisign 密钥对，私钥在发布机 `~/.tauri/note.key`（**不要提交进仓库**；CI 用 `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secret），公钥已写在 `tauri.conf.json > plugins.updater.pubkey`。`pnpm desktop:release` 默认读取 `~/.tauri/note.key`（或外部 `TAURI_SIGNING_PRIVATE_KEY`），缺失会直接报错并给出生成命令。
- **首次生成密钥**（只需一次；已生成则跳过）：`pnpm --filter @note/desktop exec tauri signer generate -w ~/.tauri/note.key --ci`，把 `~/.tauri/note.key.pub` 内容填进 `plugins.updater.pubkey`。丢失私钥将无法再签发可被旧版本接受的更新。
- **发布步骤**：`pnpm desktop:release` 后按脚本输出上传到 GitHub Release（tag `v<version>`，设为 Latest 正式版）：
  ```bash
  gh release upload v<version> \
    target/release/bundle/dmg/Note_<version>_<arch>.dmg target/release/bundle/SHA256SUMS.txt \
    target/release/bundle/macos/Note.app.tar.gz target/release/bundle/macos/Note.app.tar.gz.sig \
    target/release/bundle/latest.json --clobber
  ```
- **安全**：更新包必须通过内置公钥的 minisign 签名校验才会安装；`requireSignedVersion=true` 要求签名注释里的版本与 `latest.json` 声明的版本一致（防降级重放）；`latest.json` 经 HTTPS 获取，只决定版本号与下载地址，伪造的更新包过不了签名校验。
- **权限与数据**：应用在 `/Applications` 且当前用户无写权限时，macOS 会弹出系统授权框请求管理员密码来替换 `.app`；更新只替换应用包，`~/Library/Application Support/com.note.desktop` 下的本地库与窗口状态不受影响（数据库迁移随新版本向后兼容，旧库不会回退）。
- **失败处理**：离线、网络失败或校验失败时横幅转为「更新没有完成 · 重试下载」，不影响继续记录与同步；启动时检查失败静默，不打扰（设置 → 关于里显示「暂时无法检查更新」）。
- **验收**：用旧版本启动（或临时把 `NOTE_VERSION` 调低）能发现新版本、显示进度、完成后提示重启；重启后版本号变为新版本；失败路径不影响现有数据。

## 发布前检查清单

- [ ] 版本号四处一致（`pnpm desktop:release --dry-run` 先抓一致性）
- [ ] `pnpm verify` 全绿
- [ ] `pnpm test:e2e` 通过（关键路径 + 无障碍 + 视觉快照）
- [ ] 若改了协议/schema：ADR + `PROTOCOL` 升版 + 旧客户端 426 提示验证
- [ ] 若改了 Web/Worker/迁移：`pnpm selfhost:bundle` 重新生成并提交 `deploy/`
- [ ] `pnpm selfhost:upgrade --dry-run` / 真实升级后 `pnpm selfhost:doctor` 通过
- [ ] 桌面端：`pnpm desktop:release` 产出 dmg + `SHA256SUMS.txt` + `latest.json` + `Note.app.tar.gz(.sig)`，记录签名状态
- [ ] 把产物上传到 GitHub Release 并设为 Latest 正式版（应用内更新才会读到）
- [ ] 更新 `CHANGELOG.md`（`pnpm close-card` 自动写 Unreleased）与 README 进度