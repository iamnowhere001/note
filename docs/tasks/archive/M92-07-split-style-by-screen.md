# M92-07 · 样式大文件按屏拆分：docs.css 与 settings.css

何时读我：改知识库文档样式（`styles/docs.css` 及其 `styles/docs/*.css`）或设置弹窗样式（`styles/settings.css` 及其 `styles/settings/*.css`）时。

## 背景与痛点
- `styles/docs.css` 4423 行把总览、知识库首页/目录、文档页阅读、顶栏抽屉、编辑器与块级编辑全混在一个文件，改一处要翻整份。
- `styles/settings.css` 3277 行把弹窗基础、智能、账号安全、导入导出、去重、同步、快捷键速查全包在一个 `@layer components` 里。
- 两者都不进首屏 CSS（DocsView / SettingsView 以 `?inline` 注入），但文件体量已影响定位与评审。

## 目标
1. `styles/docs.css` 改为入口文件，按屏 `@import './docs/*.css'` 保持原顺序：`doc-page`（阅读页/正文/大纲/回顶/粘贴提示）、`overview`（总览与卡片网格）、`kb`（知识库页左栏与文档树）、`kb-home`（知识库首页/目录一页纸）、`page-chrome`（文档页顶栏/窄屏抽屉/回收站文档分组）、`editor`（编辑器基础/查找/链接/块手柄）、`editor-blocks`（块对齐/选区浮条/图片/写作模式/版本历史）。
2. `styles/settings.css` 改为入口文件，按原顺序 `@import './settings/*.css'` 拆 8 段：`dialog`、`smart`、`account`、`transfer`、`dedupe`、`sync`、`shortcuts`、`account-sync`；每段自持 `@layer components { … }`，层内顺序与原文件一致。
3. 渲染结果不变：拆分前后构建产物等价（内联 CSS 规则与顺序一致；若因多个 `@layer components` 块产生包装差异需如实记录），不动任何选择器/属性。
4. `docs/design/visual-system.md`「样式文件地图」补 docs/ 与 settings/ 子模块说明。

## 非目标
不改任何样式值、不合并重复选择器、不调整层叠顺序、不新增首屏样式、不改 DocsView/SettingsView 注入逻辑。

## 验收标准（可测）
- [x] `docs.css` / `settings.css` 只含说明与 `@import`，各子模块按原文件行范围逐段搬移（无内容丢失/重复）
- [x] 拆分后构建产物的文档与设置内联 CSS 与拆分前规则顺序一致（对比 dist 产物或逐段文本）
- [x] `pnpm check`、`pnpm verify`（含 `verify:budget` CSS 体积）通过
- [x] 定向 E2E：`docs-overview`、`docs-tree`、`docs-editor`、`docs-polish`、`settings-platform`、`settings-smart`、`shortcuts`、`settings-dedupe` 通过
- [x] `docs/design/visual-system.md` 样式文件地图已更新

## 涉及文件（预期）
- 修改：`styles/docs.css`、`styles/settings.css`、`docs/design/visual-system.md`、`docs/tasks/README.md`
- 新增：`styles/docs/*.css`（7）、`styles/settings/*.css`（8）、`docs/tasks/M92-07-split-style-by-screen.md`

## 规模 / 风险
约 19 文件 / 纯搬移无新增规则；风险：低-中（`@import` 顺序或 `@layer` 包裹若有变化会影响层叠，需构建产物比对 + 定向 E2E 兜底）。

## 验收证据
- 拆分：`docs.css` 仅 11 行入口（7 条 `@import`），`docs/` 7 文件共 4417 行（doc-page 922、overview 802、kb 596、kb-home 361、page-chrome 500、editor 503、editor-blocks 733）；`settings.css` 仅 11 行入口（8 条 `@import`），`settings/` 8 文件共 3277 行（dialog 566、smart 404、account 174、transfer 444、dedupe 119、sync 479、shortcuts 962、account-sync 136）
- 逐段搬移：按原文件行号切分并做花括号平衡校验（docs 7 段各自平衡；settings 每段包 `@layer components` 平衡）
- 产物不变：拆分前快照 `dist/` 与拆分后 `pnpm --filter @note/web build` 逐文件 `diff -rq` → **完全一致（零差异）**；`SettingsView` 分块内联 CSS 中多个 `@layer components` 已被压缩合并，无 `@import` 残留
- 质量门：`pnpm check`（12 tasks successful，0 warnings/0 errors）；`pnpm verify` → VERIFY_OK（16.8s）；`pnpm verify:docs-facts` → DOCS_FACTS_OK（另修复既有 `knowledge-base-docs.md` 522 > 520 行超限：删 2 个多余空行，正文未删）
- 定向 E2E：`docs-overview docs-tree docs-editor docs-polish settings-platform settings-smart shortcuts settings-dedupe` 51 passed（`docs-polish` 阅读位置恢复为默认 4 worker 下既有偶发抖动，单跑 `docs-polish` 2 passed）
- 文档：`docs/design/visual-system.md` 样式文件地图补 docs/ 与 settings/ 子模块及 `.llm-philosophy` 新归属

## 实际改动与偏差

docs.css 按屏拆 7 模块、settings.css 按分区拆 8 模块，入口只留 @import；构建产物与拆分前逐文件完全一致
