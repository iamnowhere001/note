# M1-08 · 主页面参考 flomo 的体验优化（卡片流 / 卡片菜单 / 标签页输入台）

何时读我：实现/评审此卡时。上游：v3.0 §3、`docs/design/visual-system.md`；依赖：M1-05、M1-06。

## 目标

把时间线主页面从「发丝线分隔的连续列表」升级为 flomo 式的独立卡片流：每张卡片有纸面与呼吸间距，操作收进右上角「…」菜单（置顶 / 编辑 / 复制正文 / 复制链接 / 删除 + 字数与编辑时间），正文标签胶囊化；顶栏提供可见搜索入口；输入台「# 标签」可点击插入；标签页复用同一输入台并自动带上当前标签。

## 非目标

不改色板不变量色值与对比度阈值、不改同步/数据模型/路由、不引入运行时依赖、不做图片/浮窗/AI 洞察等 flomo 未落地能力、不新增 Toast。

## 验收标准（可测）

- [x] `view.test.ts`：`appendTagIfMissing`（已含当前/子标签不重复追加、空内容只留标签、自动补空格）、`noteCharCount`（去空白）、`formatMonthDayTime`（同年/跨年）。
- [x] `MemoList.tsx` 拆分：`MemoCard.tsx` + `MemoMenu.tsx`，所有文件 ≤ 400 行；`MemoCard` 对外 props 保持兼容（Review / Random / Trash 仅改 import）。
- [x] 卡片为独立纸面（圆角、hair 描边、`--shadow-xs`，hover 升 `--shadow-sm`），列表 `gap` 间距；置顶 / 日期分组保留。
- [x] 卡片右上角「…」按钮（`aria-haspopup="menu"`）打开 `role="menu"` 菜单；Esc / 点击外部关闭；↑↓ 在菜单项间移动；危险项用 `--danger`；底部显示「字数统计：N」与「写于/编辑于 M月D日 HH:mm」。
- [x] 复制正文 / 复制链接成功后菜单项短暂显示「已复制」，不弹 Toast（E9）。
- [x] 正文内 `#标签` 渲染为轻量胶囊（`--accent-wash` 底 + `--accent` 字），仍可点击进入标签页。
- [x] 桌面端顶栏有可见搜索触发器（放大镜 + 「搜索卡片」+ ⌘K 键帽），点击打开搜索弹层；移动端保留图标。
- [x] 输入台「# 标签」为可点击按钮，点击在光标处插入 `#` 并聚焦；标签页顶部有输入台，提交时自动补 `#当前标签`，草稿按标签隔离。
- [x] `copy.ts` 新增文案全部入表；`pnpm verify` 全绿（含 CSS gzip ≤ 15KB、首屏 JS ≤ 200KB）。
- [x] headless Chromium 截图：浅/深色主页、菜单展开、标签页、移动端；无控制台报错。

## 涉及文件（预期）

`apps/web/src/components/{MemoList,MemoCard,MemoMenu,TopBar,Composer}.tsx`、`views/{TagView,ReviewView,RandomView,TrashView}.tsx`、`App.tsx`、`view.ts`、`view.test.ts`、`copy.ts`、`styles.css`、`docs/design/visual-system.md`、`CHANGELOG.md`、`docs/metrics/agent-log.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：`App.tsx` 已 389 行（新增 props 需压行）；`MemoList.tsx` 拆分的 import 需同步 4 处；菜单绝对定位被后续卡片遮挡（用 z-index 与不裁剪父级规避）。

## 实际改动与偏差

- `MemoList.tsx` 拆为 `MemoList`（50 行）+ `MemoCard`（284 行）+ `MemoMenu`（87 行）；新增 `IconCopy`/`IconLink`；卡片样式改为独立纸卡并同步 Random（去掉外层 panel）/Review/Trash。
- 新增纯函数 `noteCharCount`/`formatMonthDayTime`/`appendTagIfMissing`（含末尾孤立 `#` 边界）与 3 条单测；新增 COPY 键 `copyContent/copied/cardMenu/writtenAt/editedAt/collapse` 与 `wordCountLabel`/`tagComposerHint`。
- `App.tsx` 393 行；首屏 JS 175.7KB / CSS 8.7KB；`pnpm verify` 全绿；headless Chromium 核对浅/深/移动、菜单键盘导航、复制、点击外部关闭、长文展开、标签页自动补标签。
