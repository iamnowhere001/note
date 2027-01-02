# M199-01 · Web 端 PWA 收口：iOS 安装引导、启动图与离线轻提示

档位：M
何时读我：改 Web 端 PWA 清单 / 图标 / 安装入口 / 离线状态提示时。上游：M6-02（移动端 PWA）、M124-01（品牌标志）；依赖：无。

## 目标
把 Web 端「添加到主屏幕」闭环补完整：manifest 图标按 `any` / `maskable` 分声明并补 `id`；导出 iOS 主屏启动图（浅 / 深）并在 `index.html` 声明；设置 › 通用对没有安装事件的浏览器（iOS Safari、macOS Safari、App 内置浏览器）给出可照做的引导步骤；网页版未登录同步且断网时在内容列顶部给一条轻提示。

## 非目标
不做 Android 壳 / 桌面壳的离线或安装引导；不做 Service Worker 更新提示与推送；不改 share target、缓存策略与首屏数据层；不新增运行时依赖；不重画图标（沿用 M124-01 标志 SVG 导出）；不做 iPad 横屏启动图。

## 视觉目标（U3）
- 参考图：设置 › 通用分组卡（M105-01）与顶栏下 `FallbackNotice` 细提示条；沿用同一套纸面卡片、发丝描边与 12px 灰字，不新增颜色。
- 版式草图：设置 › 通用 · 安装到主屏 → 标题行「添加到主屏」+ 一句说明 + 3 步有序列表（左缩进对齐、行高 1.65）；离线轻提示在顶栏下方与存储满横幅同宽同圆角，仅一行。

## 规模说明
- 为何不拆：全部指向同一张安装体验闭环，拆开会出现「有清单无引导 / 有引导无启动图」的中间态；图标与启动图是同一批机械导出。
- 回滚顺序：先撤 `index.html` 启动图链接与 `public/splash/`，再回滚 `pwa.ts` / 设置引导 / 离线提示，最后恢复图标与 manifest。
- 每步验证：`pwa.test.ts` 核对清单 / 图标尺寸 / 启动图链接与 PNG 尺寸；E2E `pwa-install.spec.ts` 跑引导与离线态；`pnpm build && pnpm verify:budget` 守首屏预算。

## 验收标准（可测）
- [x] manifest 声明 `id`，192 / 512 图标分别有 `any`（圆角主版）与 `maskable`（满版方形）条目，不再出现 `any maskable` 合写
- [x] `index.html` 含 `apple-touch-startup-image` 链接（浅 / 深各设备尺寸），每个 href 都存在于 `public/splash/` 且 PNG 尺寸与媒体查询一致
- [x] `detectPwaInstallState` 单测：standalone → installed；有安装事件 → prompt；iPhone / iPadOS UA → ios-guide；macOS Safari → safari-guide；App 内置浏览器 → in-app；其余 → unavailable
- [x] 设置 › 通用：iOS 环境显示三步引导且无「安装」按钮；桌面 Chromium 无安装事件时不显示该分组；派发 `beforeinstallprompt` 后出现「安装」按钮
- [x] 网页版未登录同步且断网时出现离线轻提示，恢复联网后消失；桌面客户端不出现
- [x] `pnpm verify` 全绿；E2E `e2e/pwa-install.spec.ts` 通过；设置 › 通用截图与 `pnpm ui:audit settings` 无回归

## 涉及文件（预期）
`apps/web/public/manifest.webmanifest`、`apps/web/public/icons/*`、`apps/web/public/splash/*`（新增）、`apps/web/index.html`、`apps/web/vite.config.ts`、`apps/web/src/app/pwa.ts`、`apps/web/src/app/pwa.test.ts`、`apps/web/src/design/copy.ts`、`apps/web/src/design/pwaCopy.ts`（新增）、`apps/web/src/components/settings/SettingsAppearance.tsx`、`apps/web/src/components/shell/NoticeBanners.tsx`、`apps/web/src/App.tsx`、`e2e/pwa-install.spec.ts`（新增）、`docs/design/logo/README.md`

## 规模 / 风险
约 14 文件 / 约 320 行；另 50 张 PNG 为脚本机械导出（图标 4 + 启动图 44 + 1 张对照）。风险：iOS 启动图媒体查询写错不会报错只会静默不生效，用单测核对链接与 PNG 尺寸；安装引导只是说明文字，不改安装行为。

## 实际改动与偏差


- 清单：manifest 补 `id`，图标拆为 `any`（圆角主版 `note-logo-icon.svg` 导出）与 `maskable`（满版方形，新增 `icon-maskable-192/512.png`）；`apple-touch-icon.png` 与 maskable 同源。
- 启动图：新增 `apps/web/public/splash/apple-splash-*.png` 44 张（22 个 iPhone / iPad 竖屏尺寸 × 浅纸底 / 墨底），`index.html` 写 44 条 `apple-touch-startup-image`；`vite.config.ts` 把 `/splash` 排除在 Service Worker 预缓存之外（系统原生读取，不进离线壳）。生成脚本 `scripts/pwa-assets.mjs` 可重跑（依赖本机 rsvg-convert）。
- 安装引导：`app/pwa.ts` 新增纯函数 `detectPwaInstallState` 与 `pwaInstallState()`，六态 installed / prompt / ios-guide / safari-guide / in-app / unavailable；设置 › 通用按形态渲染：prompt 给「安装」按钮，iOS / macOS Safari 给三步有序列表，App 内置浏览器只给换浏览器说明，standalone / 桌面壳 / 不支持的浏览器不显示分组；步骤文案在 `design/pwaCopy.ts`（不进首屏 COPY），`pwaInstallHint` 补充「主屏应用与浏览器数据互不相通，先导出备份再导入」。
- 离线提示：`NoticeBanners.tsx` 的 `WebNotices` 在网页版未登录同步且 `online=false` 时显示一行轻提示（已登录同步沿用顶栏「离线 · N 条待同步」，不重复；桌面 / Android 壳不显示）；`FallbackNotice` 一并收进 `WebNotices`，App.tsx 保持 360 行（appSplit 守卫）。
- 测试辅助：`installMacDesktopMock` 从 `e2e/settings-platform.spec.ts` 移到 `e2e/helpers.ts` 供新 E2E 复用（无行为变化）。
- 偏差：`SettingsAppearance.tsx` 原文件未按 Prettier 缩进，`pnpm format:changed` 全文重排（纯格式，无逻辑变化）；未做 iPad 横屏启动图；启动图与系统分享菜单未上真机，Chromium 只验证了引导状态机与文案，启动图靠单测核对链接 / 媒体查询 / PNG 尺寸一致。

## 验收证据
- 单测 `pnpm --filter @note/web exec vitest run src/app/pwa.test.ts`（8 通过）：manifest `id` 与图标 purpose 分拆、4 个图标与 apple-touch 的 PNG 尺寸、44 条启动图链接的媒体查询 ↔ 文件名 ↔ PNG 尺寸互证、`detectPwaInstallState` 12 组输入；`src/design/copy.test.ts`、`src/design/copyBoundary.test.ts` 通过。
- E2E `pnpm exec playwright test --config e2e/playwright.config.ts e2e/pwa-install.spec.ts`（7 通过）：iPhone Safari 三步引导且无安装按钮、微信内置浏览器换浏览器说明、macOS Safari 程序坞步骤、`navigator.standalone` 隐藏分组、`beforeinstallprompt` 后出现「安装」并触发且消费后收起、网页版断网轻提示出现 / 恢复收起、macOS 桌面壳断网不出现。
- 视觉：`.screenshots/m199/general-ios-light.png`（390×844 浅色 iOS 引导）、`.screenshots/m199/offline-web-light.png`（1440×900 浅色离线轻提示）、`pnpm screenshot settings` 三档无回归、`pnpm ui:audit settings` 通过（1440×900 / 390×844）。
- 质量门：`pnpm verify` 15 步全绿（含 build、verify:budget：首屏 JS 226.0/240 KB、CSS 20.9/30 KB）；`pnpm verify:full` 通过并写入 `.metrics/gate.json`（与收尾 HEAD 一致）。
验证：修复 M197-01 误删的已连接同步页「账号与安全」入口与文案键（7de9b76）后，在干净工作树重跑 pnpm verify:full 通过：verify 15 步全绿，全量 E2E 394 通过 / 5 跳过 / 0 失败，证据门 gate head=7de9b76 ok=true。
偏差清零：M196-01、M197-01 的 gate 过期已在包含其改动的 7de9b76 重跑通过后清零。
