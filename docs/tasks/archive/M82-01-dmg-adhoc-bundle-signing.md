# M82-01 · 桌面端 dmg 整包 ad-hoc 签名与发布校验

档位：M

何时读我：改 `apps/desktop/src-tauri/tauri.conf.json` 的 `bundle.macOS` 签名配置、`scripts/release.mjs` 的签名检查，或更新「首次打开怎么放行」的安装说明时。

## 背景与痛点
- 0.1.6 构建产物只有主程序被 Rust 链接器做了一次临时签名（`flags=adhoc,linker-signed`），`.app` 没有 `Contents/_CodeSignature`，`codesign --verify --deep --strict` 报 `code has no resources but signature indicates they must be present`。
- 别人通过浏览器下载（带 `com.apple.quarantine`）时，Apple Silicon 上典型表现是「已损坏，无法打开」且系统设置里没有「仍要打开」按钮，只能手动 `xattr`；而发布机本身 Gatekeeper 已关闭（`spctl --status` = `assessments disabled`），本机测不出来。
- `scripts/release.mjs` 只 grep `Signature=adhoc` 就报「ad-hoc 签名」，对整包签名是否自洽没有校验；README 仍写着 macOS 15 起已失效的「右键打开」。

## 目标
1. `tauri.conf.json` 配 `bundle.macOS.signingIdentity: "-"`，让 Tauri 对整个 `.app` 做 ad-hoc 签名（免费、不需 Apple 账号）。
2. `scripts/release.mjs` 发布前跑 `codesign --verify --deep --strict`，不通过直接失败；通过后按整包签名状态输出放行提示。
3. `docs/release.md` 与 README 的安装说明改为 macOS 15+ 有效的放行步骤，`xattr` 仅作兜底。

## 非目标
不做 Developer ID 签名与公证（$99/年，仍待拍板）；不改应用代码、依赖、更新包 minisign 机制与更新流程。

## 验收标准（可测）
- [x] `tauri.conf.json` 的 `bundle.macOS.signingIdentity` 为 `"-"`；重新构建后 `Note.app/Contents/_CodeSignature` 存在，`codesign --verify --deep --strict` 退出码 0，`codesign -dv` 仍为 `Signature=adhoc`
- [x] `scripts/release.mjs` 对整包签名不自洽的 `.app` 会失败并提示原因；对修好的 `.app` 报告「ad-hoc 整包签名（未公证…）」
- [x] `docs/release.md` 与 `README.md` 的放行步骤不再出现「右键打开」，写明「系统设置 → 隐私与安全性 → 仍要打开」与 `xattr` 兜底
- [x] `pnpm desktop:release`（不发布）跑通，新 dmg 内的 `Note.app` 通过 `codesign --verify --deep --strict`，`SHA256SUMS.txt` 校验通过
- [x] `pnpm check`、`pnpm verify` 通过

## 涉及文件
- `apps/desktop/src-tauri/tauri.conf.json`（`bundle.macOS`：`signingIdentity: "-"`、`hardenedRuntime: false`）
- `scripts/release.mjs`（第 4 步签名校验与末尾提示）
- `docs/release.md`、`README.md`
- `docs/tasks/M82-01-dmg-adhoc-bundle-signing.md`、`docs/tasks/README.md`（索引）

## 验收证据
- 负例：旧产物上 `node scripts/release.mjs --skip-build` 退出 1，报「整包签名校验失败（codesign --verify --deep --strict）：… code has no resources but signature indicates they must be present」。
- 正例：`pnpm desktop:release` 退出 0，Tauri 日志 `Signing with identity "-"`（主程序 + `Note.app` 各签一次）；脚本输出「ad-hoc 整包签名（未公证，首次打开需在「系统设置 → 隐私与安全性」点「仍要打开」）」。
- 独立复核：`Note.app/Contents/_CodeSignature` 存在；`codesign -dv` 为 `Signature=adhoc`、`flags=0x2(adhoc)`、`Sealed Resources version=2 files=1`；`codesign --verify --deep --strict` 通过（valid on disk / satisfies its Designated Requirement）；挂载新 dmg 后 `/Volumes/Note/Note.app` 同样通过；`shasum -a 256 -c SHA256SUMS.txt` → `Note_0.1.6_aarch64.dmg: OK`；更新包 `Note.app.tar.gz(.sig)` 同步重新生成。
- `pnpm check` 退出 0（12 tasks cached，oxlint 0 warnings）；`pnpm verify` → `VERIFY_OK（共 6.4s）`。

## 实际改动与偏差



- 配置加 `bundle.macOS.signingIdentity: "-"` + `hardenedRuntime: false`：Tauri 默认会开 hardened runtime（签名变成 `flags=adhoc,runtime`、无 entitlements），未公证 ad-hoc 包开它没有收益，还会卡旁路 `osascript → System Events` 的 Apple Events（听写 M7-06），所以显式关掉。
- `scripts/release.mjs` 改为发布前跑 `codesign --verify --deep --strict`，不通过直接失败；文档/README/脚本末尾提示统一为 macOS 15+ 的「系统设置 → 隐私与安全性 → 仍要打开」，`xattr` 仅作「已损坏」兜底。
- 偏差：首次重建时 `hdiutil couldn't unmount disk4 - 资源忙`（bundle_dmg.sh 的 Finder 窗口占用），强制卸载残留 `rw.*.dmg` 卷后重跑即通过，未改脚本。卡片 6 个文件含 2 个文档，略超 S 档数量但单点可逆，按 M 卡收尾。
bundle.macOS 配 signingIdentity "-" + hardenedRuntime false，Tauri 对 Note.app 整包 ad-hoc 签名；发布脚本改为 codesign --verify 不通过即失败；release.md/README 放行步骤更新为 macOS 15+ 的「系统设置→仍要打开」
