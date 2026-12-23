# M1-05 · 视觉系统「纸 · 墨 · 金」与全界面精致化

何时读我：实现/评审 Web 界面观感与设计令牌时。上游：v3.0 §4.1、E3/E5/E8/E9；依赖：M0-03、M1-03；规范：[docs/design/visual-system.md](../../design/visual-system.md)。

## 目标
把 M0 阶段“能用的毛坯界面”升级为一套有主张的视觉系统：温润纸面三级层次、墨色主行动、琥珀金点睛；衬线标题与数字；统一的按钮/输入/面板/弹层/导航组件类与动效节奏；修正设置页换行、月度柱不渲染、侧栏底部被顶出等细节缺陷。

## 非目标
不改任何色板不变量色值、不改文案语义（仅新增 3 个展示文案）、不改路由/交互逻辑与状态机、不引入图标或 UI 运行时依赖、不做视觉快照/Playwright E2E 基建。

## 验收标准（可测）
- [x] `pnpm verify:guards`：无裸色值、单文件 ≤ 400 行（`App.tsx` 399 行）。
- [x] `pnpm verify:ux`：`tokens.test.ts` + `copy.test.ts` 全绿（11 个色值未动）。
- [x] `pnpm verify:budget`：首屏 CSS gzip 8.0 KB ≤ 15 KB，JS 163.8 KB ≤ 200 KB。
- [x] `styles.css` 提供派生材质/阴影/字体/动效令牌与 `.btn` `.field` `.composer` `.nav-item` `.memo-item` `.panel` `.overlay` `.seg` `.kbd` 等组件类。
- [x] `components/Icon.tsx` 提供 10 个零依赖线性图标；侧栏导航/顶栏/卡片置顶/搜索弹层使用。
- [x] 设置页「保存」按钮不再换行；月度趋势柱正常渲染；桌面端侧栏底部导航在 900px 视口内可见。
- [x] 浏览器截图（浅/深/移动/搜索/统计/设置）对比基线：层次、对齐、留白、焦点态、空态均符合规范。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`apps/web/src/styles.css`、`components/{Icon,Sidebar,TopBar,Composer,MemoList,SearchOverlay,NoticeBanners,Toast}.tsx`、`views/{Stats,Settings,Tag,Review,Random,Trash}View.tsx`、`App.tsx`、`copy.ts`、`docs/design/visual-system.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：CSS 体积接近 15KB 预算、`App.tsx` 行数贴线、Tailwind v4 层叠顺序（组件类须在 `@layer components` 内，以便工具类覆盖）。

## 实际改动与偏差
- 新增 `docs/design/visual-system.md` 视觉规范与本卡；`styles.css` 由 143 行扩为设计令牌 + 组件层（gzip 5.3 → 8.0 KB）。
- 主按钮改为墨色（`--ink`/`--bg` 对调），琥珀金收敛为语义点缀；新增 `statsSub`、`sideHeatTitle`、`sideHeatRange` 三条文案。
- 未改 `tokens.ts` 与任何测试阈值；视觉快照/axe 扫描仍为待落地项（与 CHANGELOG Pending 一致）。