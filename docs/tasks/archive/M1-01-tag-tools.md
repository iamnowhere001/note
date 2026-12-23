# M1-01 · 标签补全与重命名 / 合并

何时读我：实现/评审标签输入与标签维护时。上游：v3.0 §3.2、§3.9、§5.6；依赖：M0-03。

## 目标
输入框输入 `#` 时提供「最近使用 + 前缀匹配 + 创建新标签」补全；标签页支持重命名/合并，先在本地预览受影响卡片，确认后作为普通编辑批量改写并后台推送。

## 非目标
不做标签层级管理页、不做标签颜色/图标；不改标签解析语法（沿用 `@note/core`）。

## 验收标准（可测）
- [x] `tagCompletion.test.ts`：行首/空白/标点触发；URL/单词中间不触发；前缀匹配、创建新标签、整段替换与光标位置。
- [x] `tagRename.test.ts`：精确匹配改写、合并检测、非法/同名/空输入错误、无匹配空计划。
- [x] `Composer.tsx`：`#` 补全弹层（`role=listbox/option`），↑↓/Enter/Tab/Esc 键盘操作，IME 组合输入期间不触发；接受补全后替换片段并补空格。
- [x] `TagView.tsx`：重命名/合并面板实时预览影响张数，确认后逐卡 `engine.editNote` 落本地并 `scheduleSync`，可中断续传。
- [x] 新增文案只在 `copy.ts`（`copy.test.ts` 快照通过）。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`packages/core/src/tags.ts`、`apps/web/src/domain/tags/tagCompletion.ts`、`apps/web/src/domain/tags/tagRename.ts`、`apps/web/src/components/Composer.tsx`、`apps/web/src/views/TagView.tsx`、`apps/web/src/design/copy.ts`。

## 实际改动与偏差
- `core` 新增 `isTagBoundary` / `isValidTagName` 供补全与重命名共用；新增 `TagView.tsx` 从 `App.tsx` 拆出，保证单文件 ≤ 400 行。
- 合并/重命名确认后跳转到目标标签页（无额外成功 Toast，避免 E9 打扰）。
- 浏览器冒烟（Chromium headless）验证补全弹层、键盘接受、重命名 2 张卡片合并成功。
