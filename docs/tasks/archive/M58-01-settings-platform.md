# M58-01 · 设置区分网页版与桌面客户端（含网页版下载客户端引导）

何时读我：调整设置弹窗的平台标识、网页版/客户端差异化展示或下载客户端入口时。上游：`docs/product/invariants.md` E9 / E10；依赖：M52-01、M57-01、M4-07。

## 目标

设置弹窗明确区分当前是网页版还是桌面客户端（macOS 客户端单独标明）：左栏底部状态卡与「关于」版本行展示平台标识；网页版在「通用」与「关于」引导下载 macOS 客户端，并按网页版/客户端调整快捷键、网络代理、缓存占用等说明；桌面客户端不显示下载引导与安装到主屏。

## 非目标

不改设置分类与导航结构、不动同步与账号逻辑、不改服务端与协议；不新增运行时依赖；不在客户端做自动安装或静默下载。

## 验收标准（可测）

- [ ] `platformCopy.test.ts`：`web` / `macos` / `desktop` 平台标签互不相同；只有网页版展示下载客户端引导；下载入口指向 GitHub Releases 最新版本页。
- [ ] `e2e/settings-platform.spec.ts`：网页版左栏显示「网页版」，通用与关于展示「前往下载」并指向 Releases 最新页，快捷键与网络代理文案按网页版展示。
- [ ] `e2e/settings-platform.spec.ts`：假 Tauri 壳模拟 macOS 客户端时左栏显示「macOS 客户端」，通用与关于不出现下载引导与安装到主屏。
- [ ] 视觉快照（设置浅色 / 同步深色）更新后通过；`e2e/a11y.spec.ts`、`e2e/settings-smart.spec.ts` 通过。
- [ ] `pnpm verify` 全绿，首屏 JS/CSS 预算不超（新文案在懒加载 `platformCopy.ts`）。

## 涉及文件（预期）

`apps/web/src/design/platformCopy.ts`（+test）、`apps/web/src/App.tsx`、`apps/web/src/views/SettingsView.tsx`、`apps/web/src/components/SettingsRail.tsx`、`SettingsAppearance.tsx`、`SettingsAbout.tsx`、`SettingsShortcuts.tsx`、`SettingsNetwork.tsx`、`SettingsStorage.tsx`、`apps/web/src/design/networkCopy.ts`、`apps/web/src/styles/settings.css`、`e2e/settings-platform.spec.ts`、视觉快照、`docs/tasks/README.md`、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：低——纯展示与文案分层（新文案独立懒加载模块，不进首屏 COPY）；平台判定仅依赖既有 `isTauri()` / `isMacDesktop()`，不改数据与协议。

## 实际改动与偏差

完成：设置新增平台判定与标识（左栏状态卡与关于版本行显示网页版 / macOS 客户端 / 桌面客户端）；网页版在通用与关于展示下载 macOS 客户端引导（指向 Releases 最新页，移动端改为仅 macOS 提示），桌面端不显示下载与安装到主屏；快捷键、代理、缓存占用文案按环境区分。
验证：pnpm verify 全绿；新增 platformCopy 单测 3 例与 settings-platform E2E 2 例，a11y / settings-smart / settings-network / desktop-update / visual 快照通过。
偏差：新文案独立放懒加载 platformCopy.ts（不进首屏 COPY）；移除未使用的旧 proxyDesc。
