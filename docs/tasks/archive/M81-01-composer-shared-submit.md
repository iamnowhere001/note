# M81-01 · 输入台与编辑态主行动键统一（主题色长条「记下」/ 图标方键「保存」）与共享输入壳

档位：M

何时读我：改输入台 `Composer`、笔记编辑态 `MemoEditFields`、共享输入壳 `components/rich/RichComposerField.tsx` / `RichSubmitButton.tsx` 或 `styles/composer.css` 主行动键样式时。

## 背景与痛点
- 顶部输入台发送键是 40px 方形墨色箭头；编辑态「保存」是文字长条按钮，同为「写下笔记」的主行动键却不统一。
- 两个输入框各自重复实现富文本编辑器、格式条、隐藏选图框、工具行（`RichTools`）与动作区状态，样式与行为容易分叉。

## 目标
1. 输入台发送键改为带图标 + 「记下」文案的主题色（`--accent`）长条胶囊；空态仍退为安静纸片。
2. 编辑态保存键改用与输入台同一枚 `IconSend` 图标，做成主题色方形图标键（`aria-label="保存"`）。
3. 抽出共享 `RichComposerField`（编辑器 + 格式条 + 附件区 + 选图框 + 工具行 + 动作区）与 `RichSubmitButton`，两端复用。

## 非目标
不改富文本命令、标签/提及补全、图片压缩、发送/保存业务语义；不改草稿与同步；不新增依赖。

## 验收标准（可测）
- [x] 输入台发送键始终显示图标 + 「记下」长条，有内容时背景为主题色 `--accent`（桌面/移动、浅/深一致），空态为安静禁用态
- [x] 编辑态保存键为 36px 方形图标键（触屏 44px），与取消、字数同处底栏右侧；`aria-label="保存"` 与 Esc/⌘Enter 保存不回归
- [x] `Composer` 与 `MemoEditFields` 复用 `RichComposerField` / `RichSubmitButton`，不再各自维护格式条、隐藏选图框与工具行
- [x] 主题色主行动键对比度达标（`--accent` 底 + `--bg` 字，浅/深主题）
- [x] `pnpm check`、相关 E2E、`pnpm verify` 通过

## 涉及文件
- 新增 `apps/web/src/components/rich/RichComposerField.tsx`、`RichSubmitButton.tsx`
- 修改 `apps/web/src/components/Composer.tsx`、`MemoEditFields.tsx`、`rich/RichEditor.tsx`（导出 `RichEditorProps`）
- 样式 `apps/web/src/styles/composer.css`、`cards.css`、`touch.css`
- 测试 `e2e/cohesion.spec.ts`、`e2e/experience.spec.ts`
- 文档 `docs/design/visual-system.md`

## 验收证据
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts cohesion.spec.ts home-polish.spec.ts experience.spec.ts`（29 passed）。
- 截图：1440×900 浅/深（空态、有内容、编辑态）与 390×844 浅色，主行动键为主题色、按钮 ≥44px、无横向溢出。
- 命令：`pnpm check`、`pnpm verify` 通过。

## 实际改动与偏差

新增 RichComposerField / RichSubmitButton：输入台与笔记编辑态共用富文本编辑器、格式条、选图框、工具行与主题色主行动键（输入台「记下」长条胶囊、编辑态「保存」方形图标键）；同步视觉规范与 E2E。
验证：见「验收证据」；偏差：无。
