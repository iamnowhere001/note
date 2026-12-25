# M86-02 · 界面小组件共享：SVG 包装、图片移除按钮与补全列表

何时读我：改 `components/ui/SvgIcon.tsx`、`components/ui/ImageRemoveButton.tsx`、`components/ui/CompletionList.tsx` 及其调用方时。

## 背景与痛点
- 文档编辑器图标与预设图标各自手写一层 SVG 属性；图片移除按钮在输入台、编辑附件条（两处）、快捷小窗重复四次；富文本补全、搜索补全与小窗标签补全各自维护几乎相同的 `listbox` / `option` 结构与鼠标交互。
- 重复结构让尺寸、文案与交互修正容易漏改一处。

## 目标
1. 抽出共享 `SvgIcon` 包装，保留编辑器图标 16px / 1.7 描边 / `focusable=false` 与预设图标 62% / 2 描边 / 无 `aria-hidden` 的既有 DOM 属性。
2. 抽出共享 `ImageRemoveButton`，输入台、编辑边附件条与快捷小窗共用同一按钮结构与类名，保留各自 `aria-label` 文案来源。
3. 抽出共享 `CompletionList`，富文本 `#`/`@` 补全、搜索补全与小窗标签补全共用列表与选项结构，保留各自 id / label / className / style / key / meta 样式与 `onPick` / `onHover` 行为。

## 非目标
不改协议、schema、状态机、文案与颜色令牌；不改补全键盘处理逻辑；不新增依赖；不修改未提交的外部 M85 文件。

## 验收标准（可测）
- [x] 新增 `SvgIcon.test.ts`：编辑器图标仍为 16×16、strokeWidth 1.7、`focusable="false"`；预设图标仍为 62% 尺寸、strokeWidth 2 且 SVG 不额外带 `aria-hidden`
- [x] 新增 `ImageRemoveButton.test.ts`：按钮输出 `type="button"`、`aria-label`、`composer-image-remove` 类与 `×`；自定义文案可覆盖
- [x] 新增 `CompletionList.test.ts`：listbox/option、active 类、meta 样式与标签结构符合三处调用；富文本、搜索与小窗调用方不再内联重复列表结构
- [x] 相关 E2E（富文本补全、搜索与快捷小窗）与 `pnpm check`、`pnpm verify` 全绿；`verify:guards` / `verify:docs-facts` 仅受并发未提交 M85-01 影响（见证据与尾注）

## 涉及文件（预期）
- 新增：`apps/web/src/components/ui/SvgIcon.tsx`、`ImageRemoveButton.tsx`、`CompletionList.tsx` 与对应单测
- 修改：`apps/web/src/components/docs/editor/EditorIcons.tsx`、`components/ui/PresetIcon.tsx`、`components/Composer.tsx`、`components/EditAttachments.tsx`、`capture/CaptureImages.tsx`、`components/rich/RichCompletionList.tsx`、`components/SearchOverlay.tsx`、`capture/CaptureApp.tsx`
- 新增 E2E：`e2e/capture-window.spec.ts`

## 规模 / 风险
约 12 文件 / 120 增减行；风险：补全列表的 DOM 属性与图标 SVG 属性必须逐项保持。

## 验收证据
- 组件单测：`pnpm --filter @note/web exec vitest run src/components/ui/SvgIcon.test.ts src/components/ui/ImageRemoveButton.test.ts src/components/ui/CompletionList.test.ts` → 3 文件 6 用例通过
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts e2e/rich-editor.spec.ts e2e/critical-path.spec.ts e2e/capture-window.spec.ts --trace=off --workers=2` → 16 passed（富文本 @提及 / #标签补全、搜索关键路径、快捷小窗标签补全与拖图移除）
- 质量门：`pnpm check`（12 tasks）、`pnpm build`、`pnpm verify:ux`（28 passed）、`pnpm verify:budget`（JS 205.5/240 KB、CSS 15.1/30 KB OK）
- 守卫：`pnpm verify:guards` / `pnpm verify:docs-facts` 仅受并发未提交 M85-01 拖累（`DocPage.tsx` 401 行、`knowledge-base-docs.md` 523 行、活区卡数），本任务文件无守卫报错

## 实际改动与偏差

新增共享 SvgIcon / ImageRemoveButton / CompletionList；编辑器与预设图标、输入台 / 编辑附件条 / 快捷小窗移除按钮、富文本 / 搜索 / 小窗补全列表全部接入；新增快捷小窗 E2E 覆盖补全与图片移除。
