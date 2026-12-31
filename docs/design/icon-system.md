# 图标系统规范 · 纸墨细线（M178-01）

> 何时读我：新增 / 修改任何图标、编辑器工具图标，或调整图标尺寸与描边前。上游：[视觉规范](visual-system.md) §5、[UI 自检清单](ui-checklist.md)；守卫：`apps/web/src/components/icons/iconSystem.test.ts`。（最近复核：2026-12）

## 审查范围与结论

| 图标族 | 位置 | 数量 | 结论 |
|---|---|---|---|
| 线性主库 | `components/icons/Icon.tsx`（核心 49）+ `IconRich.tsx`（富文本 / 查看器 13） | 62 | 全部走 `base.ts` 基座；`Icon.tsx` 作为统一再导出入口 |
| 文档 / 知识库 | `components/icons/IconDocs.tsx` | 6 | 折角文档页重绘；`IconFold` 与大纲共用 |
| 地球 | `components/icons/IconGlobe.tsx` | 1 | 保持 |
| 编辑器工具条 | `components/docs/editor/EditorIcons.tsx` | 18 个独有 + 12 个共享再导出 | 重复图标并入主库；独有图标支持 `size`、统一 1.75 描边 |
| 预设彩色图章 | `components/ui/presetGlyphs.ts` + `PresetIcon` | 48 | 经审查保留（白描 2px on 彩色圆角方块是另一层视觉；存储值仍是 `DOC_ICONS` emoji） |
| Logo / favicon / PWA | `docs/design/logo/README.md`、`apps/web/public/icons/*` | — | 经审查保留，不在线性图标体系内重绘 |

审查发现并已修复：① `Icon.tsx` 触达 588 行近红线且编辑器图标写死 16px / 1.7 描边，重复定义 10 余枚图标；② `IconTag` 吊牌几何断裂、`IconMenu` 只有两线、`IconLearn` 灯带光芒线在小尺寸成噪点、`IconDocs` 正文线悬出页外、`IconDivider` 与居中文本混淆、`IconPin` 轮廓不清；③ 描边例外散落在 JSX；④ 文档目录 / 搜索分组 / 选择菜单 / 阅读翻页用 `📌`、`✓`、`←/→` 字符充当图标；⑤ 调用处尺寸从 9 到 42px 共 15 种取值。

## 规则

1. **网格与描边**：24×24 viewBox，`stroke="currentColor"`，`strokeWidth=1.75`，`strokeLinecap/Linejoin="round"`；主体活动区约 3–21，无装饰性多余线条。基座在 `components/icons/base.ts`，禁止在图标内另写 `<svg width={size} height={size} viewBox="0 0 24 24" strokeWidth=...>`。
2. **光学例外（白名单）**：
   - `IconBold` 与 `IconArrowUp` 用 `base(size, 2)`（粗体字义 / 小尺寸更新箭头需要一档更重的墨）。
   - `IconOrderedList` 数字笔画 `strokeWidth={1.55}`（密排数字略细于列表线）。
   - 实心微点统一 `r=1.35`（`IconMore` / `IconBulletList` / `IconListView`）；标签孔 `r=1.25`；`IconGrip` 六点 `r=1.8`（24 网格，与标签排序、文档块把手共用）。
   - `IconCaret` 是唯一填充微图形：保留 8×8 网格、默认 10px；调用处只允许 `size={10}`。
3. **尺寸阶梯**：调用处只允许 `10（仅 IconCaret）/ 12（紧凑指示）/ 14（行内按钮、箭头、关闭）/ 16（默认）/ 18（工具条、强调）/ 20（卡片操作、空态）/ 24（大图标、图片翻页）/ 40（插画式空态）`。默认尺寸：`Chevron` 12、`Arrow*`/`Close` 14、其余 16（`Menu` 18、`IconGrip` 14、`Caret` 10）。不再出现 9 / 11 / 13 / 15 / 17 / 19 / 22 / 26 / 42 等中间值。
4. **一义一形**：一个语义只保留一枚图标；编辑器工具条与主库共用同一枚。块把手（`blockHandleGeometry`）与标签排序共用 `IconGrip`；大纲与文档树的全部折叠共用 `IconFold`。
5. **字符清零**：界面不再用 emoji 或 `✓`、`←/→` 充当图标（`📌` → `IconPin`，`✓` → `IconCheck`，阅读翻页箭头 → `IconArrowLeft / IconArrowRight`，搜索分组知识库图标 → `PresetIcon`）。正文里的编辑性文字箭头（如「看脉络 →」）属于排版符号，不在此列。
6. **可达性**：`base()` 输出 `aria-hidden` 与 `focusable=false`；可点击图标按钮必须在外层提供文字或 `aria-label`；颜色继承 `currentColor`，不写死色值。
7. **新增图标**：优先加入 `Icon.tsx` / `IconRich.tsx`（经 `Icon.tsx` 再导出）；超过 600 行红线时另开同目录文件并由 `Icon.tsx` 再导出，不新增内联 SVG；同步在 `iconSystem.test.ts` 规则内验证。

## 本次重绘要点

- `IconLearn`：去掉两侧光芒线，改为梯形灯罩 + 灯杆 + 底座，小尺寸读作台灯而非「UFO」。
- `IconDocs`：折角纸页 + 两条正文线，收进 6–18 宽活动区，作为知识库入口与 `IconBook`（打开的书）区分。
- `IconTag`：完整圆角吊牌 + 实心圆孔，替代原先断裂的几何。
- `IconMenu`：三条等长横线（7 / 12 / 17），不再与等号混淆。
- `IconDivider`：三段等距断线横规，区别于居中文本。
- `IconPin`：平顶图钉（帽 + 身 + 针），用于置顶与目录树。
- `IconInfo` / `IconCheckCircle` / `IconMore` / `IconBulletList` / `IconListView`：统一的实心圆点与 8.5 半径圆；`IconListView` 圆点不再用 `.01` 线帽模拟。
- `IconFold`：两枚小三角 + 两条列表线（取自原大纲内联图标），大纲与文档树共用。

## 验证

- `pnpm --filter @note/web exec vitest run src/components/icons/iconSystem.test.ts src/components/ui/SvgIcon.test.ts`
- 图标样张：`.screenshots/m178-01/icon-sheet-after-light.png`（深色同名 `-dark`；改造前分族样张 `icon-sheet-before-*.png`）
- 关键页：`pnpm screenshot home settings learn learn-lesson tool-page tag map trash --out .screenshots/m178-01`
- 图标尺寸守卫会扫描所有界面 `.tsx` 的 `<Icon… size={N}>`，任何中间值会失败并列出文件与行。
