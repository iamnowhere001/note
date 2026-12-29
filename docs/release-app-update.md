# 应用内更新与签名策略

> 何时读我：排查应用内更新、改 updater 更新源/签名密钥、或评估 macOS 签名与公证路线（ad-hoc / Developer ID）前。发版流程与检查清单见 [`release.md`](release.md)。（最近复核：2026-12）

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

## 应用内更新（macOS，Tauri updater）

已接入 `tauri-plugin-updater`（ADR-0019，M25-01 / M33-01 增补）：**启动应用自动检查更新 → 桌面端侧栏头部（`note.` 右侧图标组首位）出现圆形更新图标（浅金底箭头，悬停气泡「发现新版本 vX.Y.Z」），点击展开面板下载并校验签名、原地替换 `.app` → 下载中图标外圈显示进度环，安装中就绪后变为绿色圆形上箭头，悬停气泡「重启以升级到 X.Y.Z」，点击即重启生效**（关闭面板后下载在后台继续，图标显示百分比）；设置 → 关于里也可以手动「检查更新 / 下载并更新 / 重启以更新」。前端不引入 `@tauri-apps/plugin-updater`，只通过 Rust 命令 `update_check` / `update_download` / `update_cancel` / `update_restart`、进度事件 `note://update-progress`（`{downloaded, total, stage: "downloading" | "installing"}`）与错误结构 `{code, detail}` 交互。

- **更新源**：`plugins.updater.endpoints` 指向 `https://github.com/iamnowhere001/note/releases/latest/download/latest.json`（GitHub Release 的 Latest 正式版）。`latest.json` 里 `platforms.darwin-aarch64`（Apple Silicon；Intel 为 `darwin-x86_64`）的 `url` 指向同一 Release 的规范名更新包 `note-<version>-macos-arm64.app.tar.gz`，`signature` 为对应 `.sig` 内容。草稿 Release 不参与 `latest`，所以 `publish` → `windows` 期间（含失败/超时）用户端无感知。
- **更新说明**：`scripts/release.mjs` 生成 `latest.json` 时用 `manifestNotes()` 取 `CHANGELOG.md` 中 `## [x.y.z]` 版本段作为 `notes`（缺失或空白回退 `Note vX`）；侧栏更新图标弹出的更新面板与设置 › 关于会按 `### Added/Changed/Fixed` 等小标题分组展示（面板内可滚动；关于页默认示 3 条、可展开）。
- **签名密钥**：minisign 密钥对，私钥在发布机 `~/.tauri/note.key`（**不要提交进仓库**；CI 用 `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secret），公钥已写在 `tauri.conf.json > plugins.updater.pubkey`。`pnpm desktop:release` 默认读取 `~/.tauri/note.key`（或外部 `TAURI_SIGNING_PRIVATE_KEY`），缺失会直接报错并给出生成命令。
- **首次生成密钥**（只需一次；已生成则跳过）：`pnpm --filter @note/desktop exec tauri signer generate -w ~/.tauri/note.key --ci`，把 `~/.tauri/note.key.pub` 内容填进 `plugins.updater.pubkey`。丢失私钥将无法再签发可被旧版本接受的更新。
- **发布步骤**：`pnpm release <版本>` 已包含 `desktop` → `publish`（草稿，上传 macOS 产物）→ `windows`（等待 Windows 产物）→ `promote`（双平台核对后转正 Latest）；草稿阶段更新器读不到，不会把半成品推给用户。只补发桌面端时用 `pnpm desktop:release --publish --draft`，再 `gh release edit v<version> --draft=false --latest`。等价的手动命令（脚本输出也会打印）：
  ```bash
  gh release create v<version> --title "Note v<version>" --draft --notes-file target/release/bundle/RELEASE_NOTES.md
  gh release upload v<version> \
    target/release/bundle/release-assets/note-<version>-macos-arm64.dmg \
    target/release/bundle/release-assets/note-<version>-macos-arm64.dmg.sha256 \
    target/release/bundle/release-assets/note-<version>-macos-arm64.app.tar.gz \
    target/release/bundle/release-assets/note-<version>-macos-arm64.app.tar.gz.sha256 \
    target/release/bundle/release-assets/note-<version>-macos-arm64.app.tar.gz.sig \
    target/release/bundle/release-assets/latest.json --clobber
  ```
- **安全**：更新包必须通过内置公钥的 minisign 签名校验才会安装；`requireSignedVersion=true` 要求签名注释里的版本与 `latest.json` 声明的版本一致（防降级重放）；`latest.json` 经 HTTPS 获取，只决定版本号与下载地址，伪造的更新包过不了签名校验。
- **权限与数据**：应用在 `/Applications` 且当前用户无写权限时，macOS 会弹出系统授权框请求管理员密码来替换 `.app`；更新只替换应用包，`~/Library/Application Support/com.note.desktop` 下的本地库与窗口状态不受影响（数据库迁移随新版本向后兼容，旧库不会回退）。
- **下载与节奏**：`update_check` 把查到的更新会话缓存，`update_download` 复用该结果（无缓存才补查；已是最新返回 `upToDate` 不会假装成功）；同一时间只允许一个下载任务（并发返回 `busy`）。检查超时 15s（连接 15s / 读 30s），下载不设总超时。下载阶段可「取消下载」或「后台下载」；进度事件已知总长每 1% 推送一次、未知总长每 256KB 一次。下载完成进入安装阶段（不可取消，可能弹管理员授权框）。
- **节奏与确认**：启动 1.2s 后静默检查一次，回前台或每 4h 按上次检查时间节流复查；重启更新前先落盘窗口几何。安装成功后记录 `note.update.pending`，下次启动看到新版本号时弹一次「已更新到 vX…」确认，可展开本次更新内容。
- **失败处理**：错误按 `code` 分类（`network` / `unsupported` / `signature` / `permission` / `disk` / `busy` / `install` / `unknown`）给出中文处理建议，横幅与关于页都可重试，不影响继续记录与同步；启动时检查失败静默，不打扰（设置 → 关于里显示「暂时无法检查更新」与重试）。
- **验收**：用旧版本启动（或临时把 `NOTE_VERSION` 调低）能发现新版本、显示进度、完成后提示重启；重启后版本号变为新版本；失败路径不影响现有数据。