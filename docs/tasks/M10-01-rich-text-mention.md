# M10-01 · 富文本轻标记与 @memo 提及（加粗/下划线/删除线/列表与卡片跳转）

何时读我：实现/评审此卡或查阅富文本与提及设计时。上游：`docs/adr/0018-rich-text-and-mentions.md`、`docs/design/visual-system.md`；依赖：M1-01（标签补全）、M8-02（时间胶囊，需保持共存）。

## 目标

按用户提供的 flomo 风格输入框参考图补齐编辑能力：输入框与卡片编辑支持加粗、下划线、删除线、无序/有序列表（选区浮出工具条 + 底部 `Aa` 格式面板与列表按钮），并支持输入 `@` 提及已有卡片（候选过滤、插入胶囊、渲染后可点击跳转对应卡片）；原有 `#` 标签补全、时间胶囊、草稿、图片、快捷键与同步存储保持兼容。

## 非目标

不改协议版本 / SQLite schema / 同步状态机；不新增运行时依赖（不引入编辑器库）；不做 Markdown 全量语法、代码块、表格、图片内嵌与协作编辑；不改 CaptureApp 快捷小窗与冲突对比视图。

## 验收标准（可测）

- [x] `domain/rich/richText.test.ts`（9 例）与 `mention.test.ts`（4 例）全绿：轻标记解析/转义/嵌套、列表、提及摘要与字素计数、`@` 边界与过滤。
- [x] 选中文字浮出 B/U/S/无序/有序工具条：加粗、下划线、删除线落库为轻标记，刷新后卡片渲染 `<strong>/<u>/<s>` 保留。
- [x] 底部工具栏：有序/无序列表逐行输入并正确渲染为 `<ol>/<ul>`；`Aa` 展开常驻格式栏。
- [x] `@memo`：输入 `@` 弹出候选（`role=listbox`，排除当前卡片、最多 6 条），按关键词过滤，选中插入不可编辑胶囊（`data-mention-id`），发送后卡片内胶囊可点击跳转 `#/note/<id>`。
- [x] `#` 标签补全在富文本编辑器内仍可用；草稿回填富文本、卡片编辑态原样回填并可继续加粗保存。
- [x] 快捷键：`Cmd/Ctrl+B`、`Cmd/Ctrl+U`、`Cmd/Ctrl+Shift+X`、`Cmd/Ctrl+Enter` 发送、`Esc` 关闭弹层；`Enter` 换行。
- [x] 文案全部进 `design/copy.ts` 并通过 `copy.test.ts` 键守卫；无裸 hex 颜色、无 `any`、单文件 ≤ 600 行。
- [x] `e2e/rich-editor.spec.ts` 6 条、`critical-path` / `a11y` / `visual` 通过；5 张视觉快照已按新输入台刷新。
- [x] `pnpm verify` 全绿；首屏 JS ≤ 200KB、CSS ≤ 15KB。

## 涉及文件（预期）

`apps/web/src/domain/rich/*`、`apps/web/src/components/rich/*`、`components/{Composer,MemoCard,SearchHighlighted,Icon}.tsx`、`views/{TagView,HistoryDialog}.tsx`、`App.tsx`、`domain/notes/view.ts`、`design/copy.ts`、`styles/rich.css`、`styles/composer.css`、`styles.css`、`e2e/rich-editor.spec.ts`、`scripts/screenshot.mjs`、`docs/adr/0018-*.md`、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：contentEditable 的输入法组合、跨浏览器 DOM 差异、选区浮层遮挡底部工具栏、首屏 CSS 预算仅余约 1KB。

## 实际改动与偏差

完成：新增 domain/rich（轻标记解析、纯文本换算、@memo 候选过滤）与 components/rich（contentEditable RichEditor、选区浮条与 Aa 格式面板、RichContent 渲染），输入台/卡片编辑/搜索高亮/历史版本接入，底部工具栏改为 #/图片/Aa/列表/@/时间胶囊；@ 提及插入不可编辑胶囊并在卡片内点击跳转 #/note/<id>，原有 # 标签补全、草稿、图片、快捷键与同步存储兼容；文案进 copy.ts，ADR-0018。验证：web 单测 47 文件 223 例、pnpm verify 全绿（JS 181.4KB / CSS 15.0KB），e2e rich-editor 6 条 + critical-path/a11y/visual 通过并刷新 5 张视觉快照。偏差：v3.0 原「不做富文本」范围按用户要求调整；未引入编辑器依赖；CaptureApp/冲突视图仍为纯文本。
