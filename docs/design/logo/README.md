# note 标志系统

> 何时读我：按标题定位使用本文件时（最近复核：2026-12）。

**设计概念：墨玉托纸 · 金折角 · 金句点**

一枚墨玉色圆角底，托起一张几乎铺满的大纸页：右上折起一角，纸上两道墨色字线，右下角落一枚琥珀金句点。相比旧版「浅纸底小墨卡」，纸页在 512 网格里的占比更大、明暗对比更强，在 Dock、主屏与 16px 标签页上都立得住；内核仍是「纸 · 墨 · 金」——墨玉为底，纸页为记，金点是落笔后的句点。

## 文件

| 文件 | 用途 |
|---|---|
| `note-logo-icon.svg` / `note-logo-icon-1024.png` / `note-logo-icon-512.png` | 图标主版（512 网格，圆角 118，透明圆角外缘） |
| `note-logo-icon-square.svg` | 满版方形版（无圆角、不透明），用于 `maskable` 与 `apple-touch-icon`（主体在中心 80% 安全圆内） |
| `note-logo-icon-padded.svg` | macOS 留白版（624 画布、四周 56 留白，主体占 82%），用于 `.icns` 与桌面端 PNG |
| `note-logo-mark.svg` / `note-logo-mark-inverse.svg` | 纸页标识（不带墨玉底）：浅色底带发丝描边 / 深色底直接反白 |
| `note-logo-horizontal.svg` / `note-logo-horizontal.png` | 横向组合：图标 + `note.` 字标（Georgia Bold 140 / 字距 -4，句点为手绘金色圆点） |
| `note-logo-showcase.svg` / `note-logo-showcase.png` | 标志系统展示板（浅 / 深底、尺寸阶梯、色板） |
| `tray-template.svg` | 菜单栏单色模板图标（44 网格，纯黑 + 透明镂空） |

## 规格

- 色值：墨 `#241F19`、纸 `#FAF8F3`、金 `#E6B566`（主）/ `#9C5E12`（浅底强调）；墨玉底渐变 `#332C23 → #211C17 → #14110E`；折角 `#F8D99C → #E7B468 → #C98A3A`；金句点 `#F7D489 → #E6B566 → #C98832`
- 图标网格：512 × 512，圆角 `118`，内缘 3px 渐变高光描边；纸页 `x124 y106 w272 h296`（圆角 46），折角 `96`，字线 `168×30 @ y226` / `104×30 @ y280`，金点 `r34 @ (344, 348)`
- 安全区：圆角主版四周透明留白 ≥ 12/512；满版方形（`maskable`）下主体最远角距中心约 200，小于中心 80% 安全圆半径 204.8
- 最小尺寸：16px 仍可辨（纸页轮廓 + 折角 + 金点）；favicon 优先用主版 SVG
- 横向组合：viewBox `548 × 220`，图标 160（0.3125 × 512），字标基线 y154，金点 `r15 @ (518, 139)`

## 已落地位置

| 位置 | 来源 | 规格 |
|---|---|---|
| `apps/web/public/icons/icon-192.png`、`icon-512.png` | `note-logo-icon.svg` | 192 / 512，圆角主版（manifest `any`，M199-01） |
| `apps/web/public/icons/icon-maskable-192.png`、`icon-maskable-512.png`、`apple-touch-icon.png` | `note-logo-icon-square.svg` | 192 / 512 / 180，满版不透明（manifest `maskable` 与 iOS 主屏图标） |
| `apps/web/public/icons/favicon.svg` | `note-logo-icon.svg` | 圆角主版（`index.html` 同时保留 PNG 回退） |
| `apps/web/public/splash/apple-splash-*.png` | `note-logo-mark.svg` / `note-logo-mark-inverse.svg` | iPhone / iPad 竖屏启动图：浅纸底 / 墨底各 22 尺寸（`index.html` 的 `apple-touch-startup-image`，M199-01） |
| `apps/desktop/src-tauri/icons/{32x32,128x128,128x128@2x}.png` | `note-logo-icon-padded.svg` | 32 / 128 / 256，透明留白 |
| `apps/desktop/src-tauri/icons/icon.icns` | `note-logo-icon-padded.svg` | 16–1024 共 10 档 iconset |
| `apps/desktop/src-tauri/icons/icon.ico` | `note-logo-icon-1024.png` 经 `tauri icon` | 6 档（16 / 24 / 32 / 48 / 64 / 256） |
| `apps/desktop/src-tauri/icons/tray-template.png` | `tray-template.svg` | 44 × 44 单色模板 |
| `apps/mobile/src-tauri/gen/android/app/src/main/res/mipmap-*/ic_launcher.png`、`ic_launcher_round.png` | `note-logo-icon-square.svg` | 48 / 72 / 96 / 144 / 192，满版方形 |
| `apps/mobile/src-tauri/gen/android/app/src/main/res/mipmap-*/ic_launcher_foreground.png` | `note-logo-mark-inverse.svg` | 108dp 自适应前景（纸页居中 48dp，透明底 + 墨玉底色） |
| `apps/site/public/favicon.svg` | `note-logo-icon.svg` | 圆角主版 |
| `apps/site/public/apple-touch-icon.png` | `note-logo-icon-square.svg` | 180，满版不透明 |
| `apps/site/src/assets/note-logo-horizontal.svg` | `note-logo-horizontal.svg` | 导航 / 页脚 / 404 |
| `apps/site/public/og.png` | `scripts/shoot-shots.mjs` 内嵌横向标志 | 1200 × 630 |

## 重新导出

```bash
LOGO=docs/design/logo
rsvg-convert -w 512 -h 512 $LOGO/note-logo-icon.svg -o $LOGO/note-logo-icon-512.png
rsvg-convert -w 1024 -h 1024 $LOGO/note-logo-icon.svg -o $LOGO/note-logo-icon-1024.png
rsvg-convert -w 1096 -h 440 $LOGO/note-logo-horizontal.svg -o $LOGO/note-logo-horizontal.png
rsvg-convert -w 1600 -h 1040 $LOGO/note-logo-showcase.svg -o $LOGO/note-logo-showcase.png

# Web 图标与 iOS 主屏启动图（icons/*.png、splash/apple-splash-*.png，共 44 + 5 张，需本机 rsvg-convert）
node scripts/pwa-assets.mjs
cp $LOGO/note-logo-icon.svg apps/web/public/icons/favicon.svg

# 桌面端 PNG / 托盘
rsvg-convert -w 32 -h 32 $LOGO/note-logo-icon-padded.svg -o apps/desktop/src-tauri/icons/32x32.png
rsvg-convert -w 128 -h 128 $LOGO/note-logo-icon-padded.svg -o apps/desktop/src-tauri/icons/128x128.png
rsvg-convert -w 256 -h 256 $LOGO/note-logo-icon-padded.svg -o apps/desktop/src-tauri/icons/128x128@2x.png
rsvg-convert -w 44 -h 44 $LOGO/tray-template.svg -o apps/desktop/src-tauri/icons/tray-template.png

# 桌面端 icns：按 16/32/128/256/512（含 @2x）从 padded 渲染成 icon.iconset 后
iconutil -c icns icon.iconset -o apps/desktop/src-tauri/icons/icon.icns

# 桌面端 ico：tauri icon 会输出整套平台图标，只取 icon.ico
apps/desktop/node_modules/.bin/tauri icon $LOGO/note-logo-icon-1024.png -o /tmp/tauri-icons
cp /tmp/tauri-icons/icon.ico apps/desktop/src-tauri/icons/icon.ico

# Android mipmap（5 档密度：48 / 72 / 96 / 144 / 192）
for spec in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  d=${spec%%:*}; s=${spec##*:}
  rsvg-convert -w $s -h $s $LOGO/note-logo-icon-square.svg -o apps/mobile/src-tauri/gen/android/app/src/main/res/mipmap-$d/ic_launcher.png
  cp apps/mobile/src-tauri/gen/android/app/src/main/res/mipmap-$d/ic_launcher.png apps/mobile/src-tauri/gen/android/app/src/main/res/mipmap-$d/ic_launcher_round.png
done
# 自适应前景：把 note-logo-mark-inverse.svg 居中 48dp 放进 108 画布（本仓未存中间源，说明见上表）
for spec in mdpi:108 hdpi:162 xhdpi:216 xxhdpi:324 xxxhdpi:432; do
  d=${spec%%:*}; s=${spec##*:}
  rsvg-convert -w $s -h $s ic_launcher_foreground.svg -o apps/mobile/src-tauri/gen/android/app/src/main/res/mipmap-$d/ic_launcher_foreground.png
done

# 官网
cp $LOGO/note-logo-icon.svg apps/site/public/favicon.svg
cp $LOGO/note-logo-horizontal.svg apps/site/src/assets/note-logo-horizontal.svg
rsvg-convert -w 180 -h 180 $LOGO/note-logo-icon-square.svg -o apps/site/public/apple-touch-icon.png
node apps/site/scripts/shoot-shots.mjs   # 重拍素材并重渲染 og.png（其余截图无需求变更可还原）
```