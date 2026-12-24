# M67-03 · 富文本粘贴/复制管线：HTML→Markdown 白名单、超限降级提示、编辑器适配与复制三 MIME

何时读我：实现/评审知识库文档粘贴与复制时。上游：`docs/design/knowledge-base-docs.md` §4.1–4.2、`docs/design/knowledge-base-docs-experience.md` §6；`docs/adr/0051-knowledge-base-docs-render-paste.md`；依赖：M67-01（阅读渲染器）、M68-02（编辑器接线，未落地前先交付纯控制器）。

## 目标

交付可单测的粘贴/复制纯管线：`domain/docs/html.ts` 容错 HTML 词法/树构建（无 DOM 依赖、不执行脚本、节点数上限）；`domain/docs/paste.ts` 白名单 HTML→Markdown（标题/段落/粗斜删/行内码/代码块保语言/嵌套列表/任务/引用/简单表格/链接白名单/图片丢弃计数/复杂表格与脚本样式降级，超限降级纯文本并提示）；`components/docs/clipboard.ts` 复制三 MIME（plain Markdown、语义 HTML、`application/x-note-doc+json` 引用清单）与剪贴板写入；`components/docs/editor/pasteController.ts` 编辑器无关适配决策（⌘V 富文本 / ⌘⇧V 或代码块内纯文本 / 一步插入）与剪贴板事件填充。

## 非目标

不接 Milkdown 真实编辑器与工具栏（M68-02 挂载本控制器）；不上传剪贴板图片（M68-03）；不保留字体/颜色/字号等富样式；不引入 DOMParser 之外的解析依赖（自写容错解析器便于 node 单测且零 DOM 依赖）。

## 验收标准（可测）

- [x] HTML 解析器：未闭合/错配标签容错、注释与 doctype 跳过、属性引号/无引号/布尔、实体解码、void 标签、script/style 原文屏蔽、节点数上限溢出标记；单测覆盖。
- [x] 粘贴转换：白名单结构保真（h1–h6、p/br/hr、strong/em/del、inline code、pre code 保 `language-*` 与反引号围栏、嵌套 ul/ol 缩进与有序 start、任务列表 `- [x]`、blockquote、简单表格含对齐与表头合成、a 白名单/危险 scheme 只留文字、attachment: 图片保留、外链图片丢弃计数）；复杂表格/脚本/样式/iframe/SVG 降级；`tables-degraded`/`images-dropped`/`html-too-large`/`html-too-complex`/`text-truncated` 提示；纯文本粘贴 CRLF 归一；>2MB HTML 或 >10 万节点降级纯文本，>1MB 纯文本截断并提示。
- [x] 复制管线：`buildDocCopyPayload(markdown)` 输出 plain=Markdown 源、语义 HTML（无 style/class/内部 data 属性、外链 noopener、危险链接只留文本、附件图降级链接）、note+doc JSON `{kind:'doc-selection',version:1,refs:{notes,docs}}`（去重）；`fillCopyEvent` 把三 MIME 写入假剪贴板事件对象可单测；`writeDocClipboard` 带 `navigator.clipboard` 不可用降级 `copy` 事件/`execCommand` 路径。
- [x] 粘贴适配控制器：`decidePaste({html,text,forcePlain,inCodeBlock})` 覆盖 ⌘V 富文本转 Markdown、⌘⇧V、代码块内纯文本、纯文本保留；空 HTML 回退纯文本；返回 notices 供行内提示；`insertText` 以单次编辑插入（一步撤销，优先 `execCommand('insertText')`，失败回退 setRangeText + input 事件）。
- [x] 单测覆盖以上全部（node 环境，无 DOM 依赖；剪贴板事件与插入用假对象）。`pnpm check`、`pnpm verify` 全绿；首屏预算不变。
- [ ] 浏览器 E2E（真实剪贴板事件与撤销栈）：M68-02 Milkdown 编辑器落地后接线补 E2E；本卡以纯函数与适配控制器单测覆盖，偏差写入卡尾注。

## 涉及文件（预期）

`docs/tasks/M67-03-*.md`、`apps/web/src/domain/docs/{html.ts,html.test.ts,paste.ts,paste.test.ts}`、`apps/web/src/components/docs/{clipboard.ts,clipboard.test.ts,editor/pasteController.ts,editor/pasteController.test.ts}`、`apps/web/src/design/docsCopy.ts`（粘贴降级提示文案）、`apps/web/src/styles/docs.css`（粘贴提示样式）、本卡与索引。

## 估时 / 风险

大卡：2 个提交（HTML 解析+粘贴转换 / 复制管线+适配控制器与文案样式）。风险：HTML 容错边界、表格降级、超限内存、剪贴板 API 兼容降级；不新增依赖、不把解析器拖进首屏。

## 实际改动与偏差



（收尾时填写）
新增 components/docs/clipboard.ts（buildDocCopyPayload/extractDocRefs/fillCopyEvent/writeDocClipboard：plain Markdown、语义 HTML 无 style/class/data-*、application/x-note-doc+json 引用清单）与 components/docs/editor/pasteController.ts（decidePaste/handlePasteEvent/handleCopyEvent/insertTextAtSelection/pasteNoticeLines），docsCopy 增粘贴提示文案、docs.css 增提示条样式；粘贴/复制/适配单测共 47 项全绿，check/guards/docs-facts/budget 全绿（首屏 199.5KB/240KB、CSS 14.8KB/30KB）。；偏差：M68-02 Milkdown 编辑器尚未落地，控制器与事件接线未挂载到可见编辑器，真实剪贴板/撤销栈 E2E 留待 M68-02 接入后补；以自写容错 HTML 解析器替代 DOMParser 便于纯函数单测（零 DOM 依赖、不执行脚本）。
偏差：验收未勾 1 项（--force 收尾，未勾项见验收清单）
