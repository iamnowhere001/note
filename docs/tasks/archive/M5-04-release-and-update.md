# M5-04 · 发布与更新
何时读我：实现/评审此卡时。上游：`ROADMAP.md` §4、v3.0 §5.5；依赖：M1-04。

## 目标
产出可安装的 macOS release 包与可核查的发布流程：release 构建（`.app` + `.dmg`）+ SHA-256 校验和 + 自签/未公证放行策略文档；应用版本号贯通（Web/桌面/Worker health 返回版本）；旧客户端协议不兼容（426）时提供明确升级提示与「刷新/重新加载」入口；自动更新（Tauri updater）与 Apple 公证因需新增运行时依赖/开发者账号，写成待拍板项与接入清单。

## 非目标
- 不在无 Apple Developer 账号时伪造签名/公证。
- 不新增运行时依赖（Tauri updater 插件待批准后接入）。

## 验收标准（可测）
- [x] `pnpm desktop:release`（新脚本）构建 release `.app` + `.dmg` 到仓库根 `target/release/bundle/` 并生成 `SHA256SUMS.txt`（产物已 gitignore）。
- [x] `docs/release.md`：签名/公证两条路线（Apple Developer 与自签 `xattr -dr com.apple.quarantine`）、首启 Gatekeeper 说明、版本号规则、回滚、updater 接入清单。
- [x] Web 构建注入版本号（`__NOTE_VERSION__`/`version.json`）；Worker `/api/v1/health` 返回 `version`（只增可选字段）；设置 → 关于/同步 显示当前版本并在 426 时提供「重新加载」按钮。
- [x] 单测：426 展示与版本比对纯函数；Worker health 字段兼容旧客户端不受影响。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`package.json`、`scripts/release.mjs`、`docs/release.md`、`apps/web/vite.config.ts`、`apps/web/src/vite-env.d.ts`、`apps/worker/src/app.ts`、`apps/worker/src/types.ts`、`apps/web/src/design/copy.ts`、`settingsCopy.ts`、`SettingsSync.tsx`、`apps/desktop/src-tauri/tauri.conf.json`。

## 估时 / 风险
1 个 Agent 工作轮；风险：release Rust 编译耗时较长；未签名 DMG 在新机器需手动放行（文档写清）。

## 实际改动与偏差

新增 scripts/release.mjs 与 docs/release.md，构建 Note.app + Note_0.1.0_aarch64.dmg(5.0MB) + SHA256SUMS；Web __NOTE_VERSION__/version.json、Worker health version、设置版本与 426 重新加载、compareVersions 纯函数；ad-hoc 未公证，Apple 签名与 Tauri updater 待拍板；deploy/ 已重建；package.json 同时含 M5-05 e2e 脚本
