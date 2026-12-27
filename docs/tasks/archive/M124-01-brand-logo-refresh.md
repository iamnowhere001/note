# M124-01 · 应用标志焕新：墨玉底大纸页，适配 Web / 桌面端 / 官网

档位：L（品牌视觉系统更新：标志重绘 + 多端图标导出 + 官网字标/图标；> 12 文件，需主观视觉验收）
何时读我：维护 `docs/design/logo/*` 与应用图标 / 官网品牌资产时。上游：[标志规范](../../design/logo/README.md)、[视觉系统](../../design/visual-system.md)、[UI 交付自检](../../design/ui-checklist.md)。

## 目标
- 重绘应用标志：由「浅纸底小墨卡」升级为「墨玉圆角底 + 大纸页 + 金色折角 + 琥珀金句点」，轮廓更满、对比更强，在 Dock / 主屏 / 标签页都立得住。
- 产出完整矢量族（主版 / 满版方形 / macOS 留白 / 反白 / 横向字标 / 菜单栏模板）与展示板，覆盖 512 / 128 / 64 / 32 / 16 尺寸阶梯。
- 重新导出 Web PWA / Apple 图标与 favicon、macOS `.icns` 与 PNG、Windows `.ico`、托盘模板；同步官网 favicon、导航/页脚横向字标、og 品牌标记与 apple-touch。
- 回填 `docs/design/logo/README.md` 规格与导出命令；README 顶部图标与设置关于页图标随资源自动更新。

## 非目标
- 不改应用界面配色令牌、组件样式、文案与信息架构；不改官网版式与链接。
- 不改协议 / 数据 / 依赖；不动桌面端构建配置（仍引用同名图标文件）。

## 验收标准（可测）
- [x] 标志矢量族齐备：`note-logo-icon.svg`（512 圆角）、`-square.svg`（满版）、`-padded.svg`（624 留白）、`-mark.svg` / `-mark-inverse.svg`、`-horizontal.svg`、`tray-template.svg`、`-showcase.svg`；主体最远角在中心 80% 安全圆内（≤ 204.8）。
- [x] Web：`apps/web/public/icons/{icon-192,icon-512,apple-touch-icon}.png` 与 `favicon.svg` 由新标志导出，尺寸 192/512/180；`pwa.test.ts` 通过。
- [x] 桌面：`icons/{32x32,128x128,128x128@2x}.png`、`icon.icns`（含 ic08/ic09）、`icon.ico`、`tray-template.png` 全部更新为新标志。
- [x] 官网：`favicon.svg`、`src/assets/note-logo-horizontal.svg`、`apple-touch-icon.png` 与 `og.png` 品牌标记更新；站点测试、构建与体检通过。
- [x] 展示板 `note-logo-showcase.svg/.png` 与 `docs/design/logo/README.md` 规格一致；浅底 / 深底 / Dock 多尺寸目检通过。
- [x] `pnpm check`、`pnpm verify` 通过；L 档相关截图与命令证据写入「验收证据」。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 定方向并绘制新图标矢量主版（圆角 / 满版 / 留白 / 反白） | `docs/design/logo/note-logo-*.svg` | 512/128/64/32/16 浅深底预览目检 | 无 |
| 2 | 横向字标、菜单栏模板、展示板与规范文档 | `note-logo-horizontal.svg`、`tray-template.svg`、`note-logo-showcase.*`、`README.md` | 站点导航/页脚场景预览；展示板渲染目检 | 1 |
| 3 | 导出 Web 与桌面端图标（PWA / Apple / icns / ico / tray） | `apps/web/public/icons/*`、`apps/web/index.html`、`apps/desktop/src-tauri/icons/*` | `pwa.test.ts`；sips 尺寸与 icns 成员核对 | 1 |
| 4 | 官网资产与 og 品牌标记同步 | `apps/site/public/{favicon.svg,apple-touch-icon.png,og.png}`、`apps/site/src/assets/note-logo-horizontal.svg`、`BaseLayout.astro`、`shoot-shots.mjs` | `@note/site` 测试 / 构建 / 截图检查 | 2 |
| 5 | 全量质量门、截图证据、收卡与提交 | 任务卡、CHANGELOG、截图 | `pnpm check`、`pnpm verify`、`shoot-site.mjs` | 3, 4 |

## 实际改动与偏差



- 矢量族、图标导出、官网资产与 README 规格均已落地；收尾时仅修正任务卡内失效相对链接（`../../design/` → `../design/`）。
- 偏差：未把 `pnpm verify:full` 的全量 E2E 作为本卡证据（仅品牌静态资产，不触界面逻辑）；`pnpm verify` 全绿 + `@note/site` 测试 / 构建 / 体检通过作为替代证据。

## 验收证据

- 验收 1：`docs/design/logo/` 8 个 SVG 齐备；`note-logo-icon-square.svg` 纸页角点 (124,106)/(396,402) 距中心 200.0 / 202.3 ≤ 204.8（按路径坐标计算）。
- 验收 2：`sips` 核对 `icon-192.png` 192×192、`icon-512.png` 512×512、`apple-touch-icon.png` 180×180；`apps/web/public/icons/favicon.svg` 存在且含 `aria-label="note 应用图标"`；`vitest run src/app/pwa.test.ts` 6 passed。
- 验收 3：`sips` 核对 32×32 / 128×128 / 256×256（@2x）；解析 `icon.icns` 成员含 `ic07/ic08/ic09/ic10/ic11/ic12/ic13/ic14`；解析 `icon.ico` 6 档（16/24/32/48/64/256）；`tray-template.png` 已更新。
- 验收 4：`@note/site test` 15 passed；`@note/site build` `check-dist 通过`（gzip 16.8KB / 预算 120KB）；`vue og.png` 目检品牌标记为横向图标字标。
- 验收 5：展示板 `note-logo-showcase.png` 目检：浅底圆角主版、深底反白纸页、横向 `note.` 字标、128/64/32/16 尺寸阶梯与色板齐备，与 README 规格一致。
- 验收 6：`pnpm check` 14 tasks successful + oxlint 0 error；`pnpm verify` `VERIFY_OK（共 8.2s）`。
标志焕新全链路落地：矢量族 / Web PWA / 桌面 icns·ico·托盘 / 官网 favicon·字标·og；修正任务卡相对链接并补齐验收证据。
