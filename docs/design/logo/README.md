# note 标志系统

**设计概念：折角纸卡 · 墨 · 金点**

一张墨色便签卡，右上角折起一页纸（折角为纸），卡上是两条留白文字（墨卡为记），右下角一枚琥珀金圆点（落笔后的句点）。三点合起来就是 **note.** 的字面意象，同时延续应用「纸 · 墨 · 金」的视觉主张：暖纸底、深墨主体、金色只做小面积点睛。

## 文件

| 文件 | 用途 |
|---|---|
| `note-logo-icon.svg` / `note-logo-icon-1024.png` / `note-logo-icon-512.png` | 图标主版（512 网格，圆角 116，透明圆角外缘） |
| `note-logo-icon-square.svg` | 满版方形版（无圆角、不透明），用于 `maskable` 与 `apple-touch-icon` |
| `note-logo-icon-padded.svg` | macOS 留白版（624 画布、四周 56 留白，主体占 82%），用于 `.icns` 与桌面端 PNG |
| `note-logo-mark.svg` / `note-logo-mark-inverse.svg` | 透明底标识（浅色纸面 / 深色底反白） |
| `note-logo-horizontal.svg` / `note-logo-horizontal.png` | 横向组合：标识 + `note.` 字标（Georgia Bold，句点为手绘金色圆点） |
| `note-logo-showcase.svg` / `note-logo-showcase.png` | 标志系统展示板（浅/深底、尺寸阶梯、色板） |
| `tray-template.svg` | 菜单栏单色模板图标（44 网格，纯黑 + 透明镂空） |

## 规格

- 色值：墨 `#241F19`、纸 `#FAF8F3`、金 `#E6B566`（主）/ `#9C5E12`（浅底强调）、折角渐变 `#F4CF8B → #D0913F`
- 图标网格：512 × 512，卡片 `x106 y136 w300 h240 r44`，折角 `78`，金点 `r23 @ (338, 322)`
- 最小尺寸：16px 仍可辨（卡片轮廓 + 折角 + 金点），建议 favicon ≥ 32px 时使用图标版
- 安全边距：标识四周留白 ≥ 24/512

## 已落地位置

| 位置 | 来源 | 规格 |
|---|---|---|
| `apps/web/public/icons/icon-192.png`、`icon-512.png`、`apple-touch-icon.png` | `note-logo-icon-square.svg` | 192 / 512 / 180，满版不透明 |
| `apps/desktop/src-tauri/icons/{32x32,128x128,128x128@2x}.png` | `note-logo-icon-padded.svg` | 32 / 128 / 256，透明留白 |
| `apps/desktop/src-tauri/icons/icon.icns` | `note-logo-icon-padded.svg` | 16–1024 共 10 档 iconset |
| `apps/desktop/src-tauri/icons/tray-template.png` | `tray-template.svg` | 44×44 单色模板 |

## 重新导出

```bash
LOGO=docs/design/logo
rsvg-convert -w 192 -h 192 $LOGO/note-logo-icon-square.svg -o apps/web/public/icons/icon-192.png
rsvg-convert -w 512 -h 512 $LOGO/note-logo-icon-square.svg -o apps/web/public/icons/icon-512.png
rsvg-convert -w 180 -h 180 $LOGO/note-logo-icon-square.svg -o apps/web/public/icons/apple-touch-icon.png
rsvg-convert -w 44 -h 44 $LOGO/tray-template.svg -o apps/desktop/src-tauri/icons/tray-template.png
# 桌面端 iconset：按 16/32/64/128/256/512/1024 从 note-logo-icon-padded.svg 渲染后 iconutil -c icns
```