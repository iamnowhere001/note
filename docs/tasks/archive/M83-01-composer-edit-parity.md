# M83-01 · 输入台与编辑态正文同字 + 富文本粘贴保留列表

档位：M

何时读我：改 `RichEditor.onPaste`、剪贴板富文本解析 `domain/rich/clipboard.ts`，或调整输入台 / 编辑态正文排版（`styles/rich.css`、`styles/touch.css`）时。

## 背景与痛点
- 顶部输入台正文硬编码无衬线 14px / 行高 1.8，笔记编辑态与卡片正文跟随阅读字体偏好（`--reading-font` / `--reading-size` / `--reading-leading`），同一段内容上下两处明显不同字。
- `RichEditor.onPaste` 只取 `text/plain`，从下方卡片或外部富文本复制带列表内容粘贴到输入台时列表结构 / 加粗等全部拍平成纯文本。

## 目标
1. 输入台 `.composer .rich-editor` 使用与 `.memo-edit` 相同的阅读排版变量（字体族 / 字号 / 行高 / 字距），空态占位随阅读字号缩放，移动端最小高度按阅读行高计算。
2. 粘贴优先解析剪贴板 `text/html`，复用 `parseRich` + 编辑器片段在光标处插入，保住无序 / 有序列表与加粗 / 下划线 / 删除线 / 分割线；无 HTML / 解析失败 / 超限时回退纯文本。

## 非目标
不引入第三方粘贴库或新依赖；不扩笔记编辑器语法（标题 / 链接 / 代码块仍降级为文字）；不改发送、保存与同步语义。

## 验收标准（可测）
- [x] 输入台与编辑态正文在自定义阅读字体偏好下 `font-family / font-size / line-height / letter-spacing` 完全一致（E2E）
- [x] 选中下方卡片含无序 / 有序列表的正文复制并粘贴回输入台，编辑器与发送后的卡片都保留两类列表（E2E）
- [x] 剪贴板 HTML 解析保留列表、加粗 / 下划线 / 删除线，忽略样式 / 脚本 / 图片，字面标记被转义，空 / 超限回退（单测 6 项）
- [x] 纯文本粘贴回退与图片粘贴、工具栏逐行输入列表、移动端输入台高度回归通过
- [x] `pnpm check`、相关 E2E、`pnpm verify` 通过

## 涉及文件
- 新增 `apps/web/src/domain/rich/clipboard.ts`、`clipboard.test.ts`
- 修改 `apps/web/src/components/rich/RichEditor.tsx`（粘贴逻辑拆到新增 `richPaste.ts`，保持单文件预算）、`richDom.ts`（导出 `richFragmentFromMarkup`）、新增 `richPaste.ts`
- 样式 `apps/web/src/styles/rich.css`、`touch.css`
- 测试 `e2e/rich-editor.spec.ts`
- 文档 `docs/design/visual-system.md`

## 验收证据
- 单测：`pnpm --filter @note/web exec vitest run src/domain/rich/clipboard.test.ts`（6 passed）。
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts e2e/rich-editor.spec.ts`（13 passed，含真实复制卡片列表粘贴与排版一致断言）；`cohesion.spec.ts home-polish.spec.ts experience.spec.ts`（29 passed）。
- 命令：`pnpm check`、`pnpm verify` 通过。

## 实际改动与偏差



新增剪贴板 HTML → 笔记轻标记转换模块并接入富文本粘贴；输入台正文改用与编辑态相同的阅读字体偏好变量，占位与最小高度随之缩放；同步视觉规范与测试。
验证：见「验收证据」；偏差：无。
Q：输入台与编辑态正文统一使用阅读字体偏好；粘贴优先解析剪贴板 HTML，保留列表与行内格式。验证：clipboard 单测 6 项、rich-editor E2E 13 项、相关 E2E 29 项、pnpm check / verify。
