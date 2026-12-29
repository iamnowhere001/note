# note 设计系统 · 规范（Design System）

> 何时读我：写或改 `apps/web/src` 下任何界面、样式、弹窗/菜单交互，或新增组件之前；先查本规范，再动代码。交付前的视觉目标与截图自评见 [`ui-checklist.md`](ui-checklist.md)。（最近复核：2026-12）
> 上游与审美主张见 [`visual-system.md`](visual-system.md)（「纸 · 墨 · 金」的由来与里程碑记录）；本文件是**唯一可执行的规范**：令牌、基础组件、尺寸变体、状态、布局间距。两者冲突时以本文件 + 代码 + 测试为准。

## 1. 原则

1. **一屏一个主行动**：墨色（`--ink`）主按钮永远只有一个；其余用 `btn-line` / `btn-text`。
2. **金色只做点缀与语义**：链接、标签、当前导航、置顶、焦点环、关键数字；不做大面积底色。
3. **颜色只走令牌**：组件里禁止裸十六进制与临时 `rgb()`；色值定义只在 `styles/tokens.css`（与 `design/tokens.ts` 对应，`design/tokens.test.ts` 守卫对比度）。
4. **形态只走尺度令牌**：圆角、间距、字号、控件高度、层级引用 `--radius-* / --space-* / --text-* / --control-* / --z-*`；不再在组件里新写零散 px。
5. **状态成组出现**：任何可交互组件必须定义 Default / Hover / Active / Focus-visible / Disabled；选中态用 `aria-*` 或 `.is-*`，不只靠颜色。
6. **行为只写一份**：弹层用 `DialogShell` / `useDialogA11y`，菜单用 `useMenuPopover`，下拉用 `SelectField`；不要在各业务组件里另写 Esc / 焦点圈定 / 外部点击。

## 2. Design Tokens

令牌定义在 [`apps/web/src/styles/tokens.css`](../../apps/web/src/styles/tokens.css)，测试守卫见 [`design/tokens.test.ts`](../../apps/web/src/design/tokens.test.ts)。

### 2.1 颜色（角色，不写死色值）

| 角色 | 令牌 | 用途 |
|---|---|---|
| 画布 / 侧栏 / 卡片 | `--bg` · `--panel` · `--surface` · `--surface-2` | 三级纸面与输入底色 |
| 凸起 / 主墨 | `--ink` · `--raised` | 主按钮底、选中项底 |
| 正文 / 次文 | `--ink` · `--ink-muted` · `--ink-muted-strong` | 正文 ≥7:1，次文 ≥4.5:1 |
| 线 | `--line-hair` · `--line-soft` · `--line` · `--line-strong` | 发丝装饰线 / 分割 / 控件边界（≥3:1） |
| 金 | `--accent` · `--accent-hover` · `--accent-wash` · `--accent-ring` | 链接、标签、当前态、悬停底、焦点晕 |
| 语义 | `--danger` · `--highlight` | 删除/错误，选区高亮 |

> 11 个不变量色值与 `design/tokens.ts` 一一对应；深色主题只覆盖颜色角色，不新增色值。

### 2.2 尺度令牌

| 类别 | 令牌 | 阶梯 |
|---|---|---|
| 间距 | `--space-1` … `--space-12` | 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 px |
| 圆角 | `--radius-tiny` / `--radius-chip` / `--radius-control` / `--radius-card` / `--radius-panel` / `--radius-modal` / `--radius-pill` | 6 / 8 / 10 / 14 / 18 / 22 / 999 px（`--radius-sm` 是 10px 历史别名） |
| 字号 | `--text-xs` / `--text-caption` / `--text-sm` / `--text-body` / `--text-lg` / `--text-title` / `--text-h1` | 11 / 12 / 13 / 14 / 16 / 22 / 28 px（另：`--leading-tight: 1.25`） |
| 控件高度 | `--control-sm` / `--control-md` / `--control-field` / `--control-icon` / `--control-touch` | 36 / 38 / 40 / 38 / 44 px |
| 状态 | `--focus-ring` · `--focus-offset` · `--opacity-disabled` | `2px solid var(--accent)` · `2px` · `0.55` |
| 动效 | `--dur-fast` · `--dur-base` · `--ease` | 120ms · 180ms · `cubic-bezier(0.22, 1, 0.36, 1)` |
| 阴影 | `--shadow-xs` · `--shadow-sm` · `--shadow-overlay` | 见 `tokens.css` |
| 层级 | `--z-sticky` / `--z-popover` / `--z-raised` / `--z-overlay` / `--z-chrome` / `--z-drawer` / `--z-top` | 10 / 20 / 30 / 50 / 60 / 70 / 80 |

**何时用哪一级**：容器内常规间距 8–16（`--space-2..4`）；卡片内边距 16–24；区块间 24–32；页面上下留白用 34/14（页头）与 40（底部）。圆角：小标签/键帽 6–8，按钮/输入/菜单项 10，卡片/历史版本 14，面板/弹层容器 18，居中大弹窗 22。

## 3. 基础组件规范（CSS 在 `styles/foundation.css`，行为组件在 `components/ui/`）

| 组件 | 类名 / 入口 | 尺寸与变体 | 说明 |
|---|---|---|---|
| 按钮 | `.btn` + `.btn-primary` / `.btn-line` / `.btn-text` / `.btn-danger`，尺寸 `.btn-sm` | md 38px / sm 36px；圆角 `--radius-control`；内边距 0 16（sm 0 12） | 主按钮墨底纸字；`btn-text` 最小高 32px（触屏 44px） |
| 图标按钮 | `.icon-btn` | 38×38，触屏 44×44 | 必须有 `aria-label` |
| 输入框 | `.field`（textarea 用 `textarea.field`） | 40px；紧凑 `.field-sm` 36px | 聚焦用金色边 + `--accent-ring` 晕 |
| 下拉选择 | `SelectField`（`components/ui/SelectField.tsx`） | `size="md"` 35–38px（设置行）/ `size="sm"` 36px 最小宽 128（页头工具条） | 原生 `<select>` + `.select-wrap` 自绘箭头；禁止手写裸 select 或 `!` 覆盖 |
| 分段控件 | `.seg` + `.seg-btn[aria-pressed]` | 按钮 34px，圆角 12/9 | 主题、搜索排序、标签范围 |
| 开关 | `Switch`（`components/SettingsPrimitives.tsx`） | 36×20 | `aria-checked` 驱动 |
| 标签胶囊 | `.chip`（20px）/ `.tag-inline` | 圆角 `--radius-pill` | 可点击的标签进标签页 |
| 面板 / 卡片 | `.panel`（+ `.panel-pad` 24/26） | 圆角 `--radius-card` 或 18 | 统计、学习、回顾共用 |
| 对话框 | `DialogShell` + `useDialogA11y` | 默认 460px；`.dialog-panel-wide` 560px；`.tag-sort-panel` 420px | 标题 + 可选 `subtitle`，右上关闭；挂 body portal |
| 菜单 / 浮层 | `useMenuPopover` | 锚定触发元素：`align`（end 默认 / start）、`gap` 4、视口钳制、底部放不下向上翻 | 统一首项聚焦、↑↓ 循环、Home/End、Esc 归还焦点、Tab 收起、外部点击收起 |
| 页头 | `.page-head` / `.page-title` / `.page-sub` / `.eyebrow`（**懒加载** `styles/page.css`） | 标题 28px（移动 23px）；eyebrow 11px/字距 0.18em | 懒加载视图显式 `import '../styles/page.css'` |
| 空态 | `.empty-state` / `.empty-state-hint` | — | 文案只从 `design/copy.ts` 取 |
| Toast | `.toast` | 底部居中，z 使用 `--z-overlay` | 不弹「保存成功/同步成功」类提示（E9） |

## 4. 状态矩阵

| 组件 | Hover | Active | Focus-visible | Disabled | 选中 / 当前 |
|---|---|---|---|---|---|
| `.btn-primary` | 墨色提亮 12%（`color-mix`）+ `--shadow-sm` | `translateY(0.5px) scale(0.985)` | 全局焦点环 | 退为安静描边（透明底 + `--ink-muted` + `--line`），`opacity .78`，禁点击 | — |
| `.btn-line` | `--accent-wash` 底 + `--ink-muted` 边 | 同上 | 同上 | `opacity: var(--opacity-disabled)` + `not-allowed` | — |
| `.btn-text` / `.btn-danger` | `btn-text`：墨字 + 金晕底；`btn-danger`：淡红底 + 红字 | 同上 | 同上 | 同上 | — |
| `.icon-btn` | `--accent-wash` 底、墨字 | 轻微下沉 | 焦点环 | `opacity: var(--opacity-disabled)` + `not-allowed` | 用 `aria-pressed/expanded` |
| `.field` / `select.field` | 边框 `--ink-muted` | — | `:focus`：金色边 + `0 0 0 3px var(--accent-ring)` | `opacity: var(--opacity-disabled)` + `not-allowed` | — |
| `.seg-btn` | 字色转 `--ink` | — | 焦点环 | — | `aria-pressed="true"`：`--raised` 底 + `--shadow-xs` + 600 |
| `.tag-menu-item` / `.memo-menu-item` | `--accent-wash` 底；危险项淡红底 | — | 同 hover | `opacity: .45`（`memo-act`） | `is-danger` 用 `--danger` |
| Dialog / 灯箱 / 搜索 | — | — | 打开聚焦容器或首个控件，Tab 圈定，关闭归还焦点 | — | `aria-modal="true"` |
| Menu | — | — | 首项聚焦，↑↓ 循环，Home/End | 菜单项 `disabled` 不参与 Tab | `aria-expanded` 在触发按钮上 |

**焦点环**：统一 `outline: var(--focus-ring); outline-offset: var(--focus-offset)`；**不再用全局 `border-radius` 改写**，焦点形状跟随组件自身圆角。输入类用 `box-shadow` 晕（`--accent-ring`）是因为其需要内嵌边界。

**输入法**：所有弹层/菜单的键盘接管在 `e.isComposing || keyCode === 229` 时让出；编辑器内 Enter/Esc 同理。

## 5. 布局与间距

| 区域 | 规范 |
|---|---|
| 主内容列 | `max-width` 走 `tokens.css` 版心令牌（M143-01）：阅读 / 统计 / 地图 / 思维工具·知识库总览 / 知识库工作区分别取 `--col-reading`（760 / ≥1680 840 / ≥2080 880）、`--col-stats`（760 / 920 / 1000）、`--col-map`（1180 / 1380 / 1500）、`--col-tools`（1360 / 1520 / 1640）、`--col-kb`（1520；≥1680 `none` 白纸铺满窗口）；`<main data-width>` 选档，`.app-main` 负责对齐与 `padding-bottom: 7rem`；左右内边距 16（移动）/ 24（紧凑 768–1100）/ 32（其余桌面） |
| 侧栏 | 桌面 `--sidebar-w`：默认 252、紧凑（768–1100）232、大屏 ≥1680 为 272、≥2080 为 288；移动端为 268px 抽屉（`--sidebar-drawer-w`）；`--z-drawer` 层级 |
| 顶栏 | `.topbar-inner` 与 `.notice-banner` 随所在阅读列取 `--col-reading`（思维工具加宽 `.is-wide` 取 `--col-tools`），左右内边距同主列 `--main-gutter` |
| 弹窗 | 通用 `.dialog-overlay` 顶部留白 `clamp(1rem, 8vh, 3rem)`、遮罩可纵向滚；通用 `.dialog-panel` 限高 `100%` 内滚，矮视口（1024×665 / 720×520）底部操作滚动可达；`.tag-sort-panel`（82vh + 列表内滚）与 `.related-dialog` 自带内滚不套用 |
| 设置弹窗 | `min(1000px, 100%)` × `min(760px, 100vh - 48px)`，左栏 216px；`<1024` 单列 |
| 断点 | 767px（移动）、1023px（设置收栏）、1240px（地图双栏）；版心分档 768（紧凑起）/ 1101（默认）/ 1680（大屏一档）/ 2080（大屏二档），覆盖写在 `tokens.css` 尾部，规则在 `styles/layout-responsive.css` |
| 触屏 | `@media (max-width: 767px), (pointer: coarse)`：按钮、图标按钮、输入、下拉、侧栏工具至少 44px（`--control-touch`） |
| 页面节奏 | 页头 `padding: 34px 0 14px`；日签分组 `padding-top: 18px`；列表项间距 10；卡片内边距 18–22 |

## 6. 样式分层与文件地图

- **首屏（计入 15KB CSS 预算）**：`styles.css` → `tokens` → `base` → `foundation` → `sidebar` → `composer` → `rich` → `cards` → `touch` → `overlays` → `layout-responsive`（桌面版心 / 顶栏 / 侧栏宽度 / 弹窗兜底，必须在 `utilities` 前以压过属性工具类）→ `utilities` → `desktop`。
- **懒加载（不计入首屏）**：
  - `views.css`（每周/统计/回收站/每日回顾）、`stats.css`（含 `.panel-pad`）、`learn.css`、`map.css`、`map-layout.css`（地图总览版式，排在 `page.css` 之后）、`walk.css`、`conflicts.css`（`?inline` 注入）、`settings.css`（`?inline`）、`lightbox.css`（`?inline`）；
  - `page.css`（页面头部、`.eyebrow`、`.topic-title-icon`、`.select-wrap/.field-select`、`.history-*`、`.animate-in`；回看五页共用 `.paper-sheet` / `.paper-empty` / 区块标题 / 圆标 / 紧凑分段 / 触屏 44px / 统计目录遮罩，须排在各模块 CSS 之后）——所有用到页头/下拉的懒加载视图显式 import；
  - `tagsort.css`（标签排序弹窗，打开时 `import()` 按需加载）。
- **规则**：只给懒加载视图用的样式不要放进首屏文件；把首屏规则搬到懒加载文件时，记得在对应懒加载模块里 import。改动后跑 `pnpm verify:budget`。

## 7. 新组件检查清单

1. 先查本表与 `styles/foundation.css`，可组合就不新增类；
2. 新增样式写进对应界面区域的 `styles/*.css` `@layer components`，颜色/尺度用令牌；
3. 交互组件：弹层复用 `useDialogA11y`（或 `DialogShell`），菜单复用 `useMenuPopover`，下拉复用 `SelectField`；
4. 补齐状态（禁用/空/错误/离线）与文案（`design/copy.ts`），保证键盘可达、输入法安全；
5. 交付前按 [`ui-checklist.md`](ui-checklist.md) 跑 `pnpm screenshot` 看图自评并写截图证据；
6. 跑 `pnpm check`、`pnpm verify:ux`、`pnpm verify:guards`、`pnpm verify:budget`，必要时跑 e2e 与截图。