# M178-01 · 图标系统审查与设计优化：一套「纸墨细线」图标

> 何时读我：改 `components/icons/*`、编辑器图标、图标尺寸或图标规范前。上游：[视觉规范](../../design/visual-system.md) §5.1、[图标系统](../../design/icon-system.md)、[UI 自检清单](../../design/ui-checklist.md)。

档位：L
成本自报：轮次 1 / 返工 0 / 模型 强

## 目标

完成全应用图标审查并落地一套可维护的图标系统：所有线性图标回到同一 24 网格 / 1.75 描边 / 圆角端点；重绘语义或造型薄弱的图标；合并重复图标包与散落的内联/字符图标；把调用处尺寸收束到统一阶梯，并加守卫测试与图标样张，避免再次漂移。

## 非目标

不改应用 Logo / favicon / 预设彩色图章（只审查并记录结论）；不改图标存储值（`DOC_ICONS` emoji 仍是数据）；不改路由、数据模型、同步协议；不新增依赖。

## 视觉目标

- 参考：现有「纸 · 墨 · 金」细线风格 + Lucide/Linear 的几何纪律；抄 3 点：① 图标是一笔细墨，24 网格、1.75 描边、round cap/join，主体控制在 3–21 的活动区，不加多余装饰；② 每个字义只画一个清晰轮廓：灯（学习）去掉杂乱光芒、文档页用折角纸页、标签是完整吊牌加实心孔、菜单三线等长、分割线用断线横规；③ 深色与浅色都只用 `currentColor`，实心微点仅用于圆点/孔/把手，默认尺寸与调用处尺寸统一收束。
- 版式：不改变现有布局；图标默认 16px，紧凑语义（Chevron 12 / Close、Arrow 14）保留默认；调用处只允许 10（Caret）/12/14/16/18/20/24/40。
- 细节：所有图标 `width=height=size`、`viewBox="0 0 24 24"`、`aria-hidden`；`EditorIcons` 与 `Icon` 共用同一套重复图标，编辑器图标可传 `size` 默认 16；文档、搜索、选择菜单、阅读翻页不再用 emoji 或字符充当图标。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 图标基座：抽出 `base.ts`（`IconProps` / `ICON_STROKE` / `base(size, stroke)`）；`Icon.tsx` 拆出 `IconRich.tsx` 并做 barrel；`IconDocs` / `IconGlobe` 改用基座 | `components/icons/{base,Icon,IconRich,IconDocs,IconGlobe}.tsx` | 单测 / `pnpm check` | — |
| 2 | 重绘薄弱图标并统一细节：Learn / Docs / Tag / Menu / Divider / Pin / Info / CheckCircle / Grip / 圆点类 / 描边例外 | `components/icons/Icon.tsx`、`IconDocs.tsx`、`IconRich.tsx` | 图标样张截图 | 1 |
| 3 | 合并重复：`EditorIcons` 复用共享图标（Bold / Strike / Underline / BulletList / OrderedList / Link / Image / Trash / Copy / Plus / Pencil / Find），其余编辑器图标支持 `size` 且用 1.75；`blockHandleGeometry` 复用 `IconGrip`；`DocsOutline` 复用 `IconFold` | `components/docs/editor/{EditorIcons,blockHandleGeometry}.tsx`、`components/docs/DocsOutline.tsx`、`components/ui/SvgIcon.test.ts` | 单测 / 编辑器截图 | 1–2 |
| 4 | 清除字符图标与尺寸漂移：`KbDirList` 📌→`IconPin`、`SearchDocsGroup` 表情→`PresetIcon`、`SelectionMenus` ✓→`IconCheck`、`LearnLesson`/`ToolPage` 翻页箭头→`IconArrow*`；调用处尺寸收束到统一阶梯；新增 `iconSystem.test.ts` 守卫 | 上述组件 + `styles/docs/{kb-home,editor-blocks}.css`、`styles/learn.css`、约 70 处 `size` 调用、`components/icons/iconSystem.test.ts`（新） | 守卫测试 / `pnpm check` | 1–3 |
| 5 | 规范与证据：`docs/design/icon-system.md`、视觉规范 §5.1、文档索引、UI 清单；图标样张前后对比 + 关键页浅/深/移动截图 + `ui:audit` + 受影响 E2E；CHANGELOG | `docs/design/{icon-system,visual-system,ui-checklist}.md`、`docs/README.md`、`CHANGELOG.md`、本卡 | `pnpm verify` + E2E + 截图 | 1–4 |

## 验收标准

- [x] 图标库统一：`base.ts` 统一 24 网格 / 1.75 描边；图标文件均 ≤ 600 行；`Icon` / `IconDocs` / `IconGlobe` / `IconRich` / `EditorIcons` 无重复定义，`EditorIcons` 默认 16 且可传 `size`。
- [x] 薄弱图标完成重绘并统一：Learn 灯、Docs 折角文档、Tag 吊牌、Menu 三线、Divider 断线横规、Pin 图钉、Info / CheckCircle / 圆点 / Grip 细节一致；图标样张浅/深下无破线、无溢出。
- [x] 内联与字符图标清零：📌、✓、翻页 `←/→` 均由矢量图标承担；`blockHandleGeometry` 与 `DocsOutline` 复用共享 `IconGrip` / `IconFold`。
- [x] 调用处图标尺寸全部落在 10（仅 Caret）/12/14/16/18/20/24/40 阶梯，`iconSystem.test.ts` 通过并锁定规则。
- [x] 图标规范文档与索引更新；浅/深/移动截图与 `ui:audit`、`pnpm check`、`pnpm verify`、受影响 E2E 通过。

## 验收证据

- 图标库统一：`components/icons/base.ts` 统一 `ICON_STROKE = 1.75`、24 网格与 `aria-hidden/focusable=false`；`Icon.tsx` 463 行（≤600）、`IconRich.tsx` 133 行、`IconDocs.tsx` 6 图标、`IconGlobe.tsx` 1 图标、`EditorIcons.tsx` 194 行（18 独有 + 12 共享再导出，支持 `size` 默认 16）。`pnpm --filter @note/web exec vitest run src/components/icons/iconSystem.test.ts src/components/ui/SvgIcon.test.ts src/app/appSplit.test.ts` 通过（8 例）。
- 重绘与样张：`.screenshots/m178-01/icon-sheet-before-{1,2,4}.png` 对 `icon-sheet-after-{light,dark}.png`；看样张确认 `IconLearn` 无光芒、`IconDocs` 为折角页、`IconTag` 吊牌完整带孔、`IconMenu` 三线等长、`IconDivider` 三段断线、`IconPin` 为图钉、`IconInfo` / `IconCheckCircle` / `IconMore` / `IconBulletList` / `IconListView` 圆点一致；40px 下无破线/溢出。
- 内联与字符图标：`KbDirList` → `IconPin`；`SearchDocsGroup` → `PresetIcon`；`SelectionMenus` → `IconCheck`；`LearnLesson` / `ToolPage` 翻页 → `IconArrowLeft / IconArrowRight`；`DocsOutline` 删除本地折叠 SVG 改用 `IconFold`；`blockHandleGeometry` 删除本地六点 SVG 改为再导出 `IconGrip`。`iconSystem.test.ts` 扫描界面禁止 `📌` / `✓` 通过。
- 尺寸阶梯：调用处 `size` 统一到 `10（仅 Caret）/ 12 / 14 / 16 / 18 / 20 / 24 / 40`；`iconSystem.test.ts` 第 3 例扫描全部界面调用通过；全站显式尺寸现为 10/12/14/16/18/20/24/40。
- 场景截图：`pnpm screenshot home settings learn learn-lesson tool-page tag map trash --out .screenshots/m178-01`（24 张，桌面浅 / 桌面深 / 移动浅）；已读 home 桌面浅/深、home 移动浅、settings 桌面浅、settings 桌面（回收站）浅、learn 桌面浅/移动浅、learn-lesson 桌面浅、tool-page 桌面浅、tag 桌面浅，侧栏四组图标、三线菜单、设置行图标、翻页箭头对齐，无横向溢出。
- 机检：`pnpm ui:audit home settings learn` 通过（桌面 1440×900、移动 390×844；提示项仅命中区 <44px：home 7 / settings 21 / learn 27，首轮 settings 出现一次 axe color-contrast 偶发，单跑 `node scripts/ui-audit.mjs settings` 与复跑 `home settings learn` 均通过）。
- 质量门：`pnpm check` 通过（14 tasks，oxlint 0 warning / 0 error，1207 files）；`pnpm verify` 通过（`VERIFY_OK`，10.6s：guards、check、test:sync、test:contract、test:desktop、build、budget、docs-facts 全绿）；`pnpm verify:guards` 通过（1330 文件 / 422 文档）。
- 文档：`docs/design/icon-system.md` 新建；`docs/design/visual-system.md` §5 Icon 行与 `.composer-tool` 18px 更新；`docs/design/ui-checklist.md` 图标阶梯；`docs/README.md` 索引；CHANGELOG 由 `close-card --changelog` 写入。

## 实际改动与偏差

- 图标基座与拆分：新增 `base.ts`、`IconRich.tsx`（富文本 / @ / 查看器 / 六点柄 13 图标）、`iconSystem.test.ts`；`Icon.tsx` 从 589 行降至 463 行并统一再导出；`IconDocs.tsx` / `IconGlobe.tsx` 走 `base.ts`；`EditorIcons.tsx` 重写为 18 独有图标 + 12 共享再导出；`SvgIcon.test.ts` 描边断言 1.7 → 1.75。
- 重绘：`IconLearn` 去光芒、`IconDocs` 折角页+两条正文线、`IconTag` 完整吊牌+r1.25 实心孔、`IconMenu` 三线、`IconDivider` 三段等距断线、`IconPin` 帽线+梯形身+针、`IconInfo` r1 实心点、`IconCheckCircle` r8.5、`IconMore` / `IconBulletList` / `IconListView` 圆点 r1.35、`IconGrip` 六点 r1.8、`IconFold` 两枚三角+两行；光学例外：`IconArrowUp` / `IconBold` 用 `base(size, 2)`，`IconOrderedList` 数字 `strokeWidth={1.55}`，`IconCaret` 保留 8×8 填充微图形与默认 10px。
- 尺寸归一：74 个 TSX 文件、153 处 `<Icon… size={N}>` 归一到阶梯；仅动 `size` 数值，未改布局/逻辑。
- 偏差 1（共享组合根回归修复）：M176-01 提交时把 `App.tsx` / `AppViewport.tsx` 整体格式化到 480 / 323 行，触发 `appSplit.test.ts` 行数红线；本次将 `App.tsx` 的本地外壳状态抽到 `app/useAppLocalState.ts`、浮层 props 组装抽到 `app/appOverlaysProps.ts`，`AppViewport.tsx` 保持 298 行；`App.tsx` 压缩到 ≤360 行并保持 Prettier clean。此为跨任务共享文件修改，提交时与原图标改动同卡说明。
- 偏差 2：`Icon` 预设 48 个彩色图章与 Logo / favicon 仅审查未改（结论已写入 `docs/design/icon-system.md`）；`DOC_ICONS` 存储 emoji 未改，避免动数据。
- 偏差 3：`docs/design/icon-system.md` 中 Icon.tsx 核心图标统计以当前导出为准（49 核心 + 13 富文本/查看器）。
