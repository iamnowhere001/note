# ADR-0021 · 编辑器增强：标签实时着色、`---` 分割线与卡片编辑态完整工具

状态：采纳（2026-12-21，用户提供 flomo 编辑器参考截图，要求对照优化应用功能）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
M10-01（ADR-0018）已把轻标记富文本与 `@memo` 提及带入输入台与卡片编辑态，但对照参考截图仍有四处可见差距：
1. 编辑器（输入台与卡片编辑态）里的 `#标签` 与正文同色，输入时难以辨认；
2. 正文里的 `---` 独占行按普通文字渲染，不能成为真正的分割线，格式栏也没有入口；
3. 卡片编辑态底部只有 B/U/S 与列表按钮，缺 `# 标签`、`图片`、`Aa` 格式面板与 `@ 提及`，且编辑时不能补全标签/提及、不能增删图片；
4. 首屏预算已贴线（JS 200.0/200.0KB、CSS 14.9/15.0KB），新增能力前需要把非首屏视图移出首屏资产。

## 决策
1. **标签实时着色不改 DOM**：`RichEditor` 在每次输入/回填后，把编辑器内合法 `#标签` 的文本区间交给 CSS Custom Highlight API（`CSS.highlights` 的 `rich-tag`，样式 `::highlight(rich-tag) { color: var(--accent) }`）。正则/边界规则沿用 `@note/core` 的 `parseTags`，与卡片标签胶囊同源；不支持 Highlight API 的环境静默无色，编辑与保存不受影响。不把标签包成 `<span>`，避免破坏 contentEditable 光标、IME 组合与撤销栈。
2. **轻标记新增分割线**：独占一行且首尾可留空白的 `---`（≥3 个 `-`）解析为 `{ kind: 'divider' }` 块；`RichContent` 渲染为 `<hr class="rich-divider">`；编辑态仍显示字面 `---`（与参考截图一致，DOM 用 `data-divider` 块表示），`serializeEditor` 往返还原为 `---`；`richToPlain` 保留 `---` 行（复制不丢分隔，字数口径与输入一致）；`Aa` 格式面板新增「分割线」按钮在光标处插入 `---` 行。其余 Markdown 语法仍不引入。
3. **卡片编辑态与输入台共用工具行**：抽出 `RichTools`（`# 标签` / `图片` / `Aa 格式` / `无序列表` / `有序列表` / `@ 提及`），输入台与卡片编辑态共用同一组件与样式；`Aa` 在两端都切换常驻格式栏（B/U/S/列表/分割线）。
4. **编辑态补全与图片**：`MemoCard` 编辑渲染拆到 `MemoEditFields`，接收来自 `RichCandidatesProvider`（App 提供的稳定引用，避免每张卡片重渲染）的标签/提及候选；`#`/`@` 补全与输入台一致，提及排除当前卡片。编辑态可移除已有图片、新增图片（沿用 `useComposerImages` 的缩放/缩略图/注册表管线，合计不超过 9 张），保存时通过既有 `engine.editNote({ content, attachmentIds })` 一并写入并调用 `linkAttachmentsToNote`；取消不写库。
5. **首屏预算腾挪（不改守卫阈值）**：`React.lazy` 加载非首屏视图（设置弹窗、回顾/每周/统计/随机/回收站/冲突/胶囊/那年今日/主题/历史版本弹窗），并把动态 import 的分块输出到 `dist/chunks/`（与 `sqlite-wasm/`、`changelog.md` 一样不属于首屏资产；`dist/assets` 只保留入口 JS/CSS，`verify:budget` 的口径回到其注释声明的「首屏体积」）。

## 备选与否决理由
- 把 `#标签` 包成 `<span class="rich-tag">` 并在 `onInput` 重写 DOM：会打断中文输入法组合、光标与撤销栈，contentEditable 跨浏览器差异大，否决。
- 双层面板（透明 textarea + 高亮镜像层）：需精确复刻换行、列表、加粗与滚动，维护成本高，否决。
- 把分割线改为 `execCommand('insertHorizontalRule')` 的 `<hr>`：contentEditable 中 `<hr>` 两侧光标/删除行为不可控，且与参考图编辑态字面 `---` 不一致；改为块级表示 + 序列化回 `---`。
- 改 `verify:budget` 阈值或把分块留在 `dist/assets` 靠删功能腾空间：阈值是红线，不动；分块本身不属于首屏，输出目录对齐既有约定。

## 兼容性与后果
- `notes.content` 仍是单个字符串：`---` 只新增一种解析块，旧客户端/旧版本仍按字面显示，不丢数据；协议、SQLite schema、同步状态机零改动。
- 编辑附件沿用 `attachmentIds` 字段与既有上传/注册管线，不新增表与接口；`onEdit(id, content, attachmentIds?)` 只增可选参数。
- 标签着色依赖 CSS Custom Highlight API（Safari 17.2+/Chrome 105+/Firefox 140+）；不支持时无高亮但功能完整。
- 懒加载视图首次进入多一次分块请求（同一静态资源目录，PWA 预缓存覆盖 `dist/chunks/`）；行为与路由不变。
- 语义锁定：`domain/rich/richText.test.ts`（分割线解析/往返/字数）、`e2e/rich-editor.spec.ts`（标签高亮、编辑态工具栏/补全/图片、分割线渲染）。