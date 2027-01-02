# ADR-0051 · 文档渲染管线与安全边界（含 HTML→Markdown 粘贴与复制）

状态：采纳（2026-12-24，M65-03）；2026-12-26 由 ADR-0057 修订：下划线 / 字体颜色 / 背景颜色三种内联 HTML 白名单标签进入支持子集，粘贴不再一律丢弃颜色与下划线。
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
知识库文档需要阅读 GFM、任务列表、脚注、提示块、数学（P1 KaTeX）、代码高亮、文档/卡片内链与附件图片，并从网页、飞书、Notion、Word 粘贴时保留标题/列表/表格结构。两条安全红线不能破：渲染层禁止 `dangerouslySetInnerHTML`；不执行外部脚本/样式/事件属性且不因打开文档泄露追踪请求。把 Markdown 渲染成 HTML 字符串再注入，或把粘贴进来的 HTML 原样存库/渲染，都会重新引入 XSS 与样式污染面。完整映射表与测试门见 `docs/design/knowledge-base-docs-experience.md` §2–§3、§6 与主方案 §7。

## 决策
- **阅读管线**：`Markdown → remark-parse → mdast → remark-gfm（含脚注）→ remark-math → 本地插件（提示块 / 链接分类 / 标题 slug 与 TOC）→ React 元素树`；TOC 与锚点由同一次解析产出；禁止 `dangerouslySetInnerHTML`。全部渲染依赖（渲染器、样式 `docs.css`）仅随 `#/docs/...` 路由懒加载，不进首屏静态闭包。
- **代码高亮与扩展**：lowlight 按语言 dynamic import（失败退化为纯文本，不影响复制与阅读）；KaTeX 仅在出现数学节点时按需加载（P0 数学降级为等宽 TeX 源；自托管字体只进文档按需资源）；Mermaid 不进 P0，P1 单独立项与预算。
- **链接与标题**：URL 白名单 `http:`、`https:`、`mailto:`、`note:`、`doc:`、`attachment:`；其余 scheme（`javascript:`、`data:`、`vbscript:`、`file:`）与相对路径只显示文本、不生成可点链接；外链 `target="_blank"` + `rel="noopener noreferrer"` 并提示域名。标题 slug 保留中文、NFKC/去标点，重复追加 `-2`/`-3`，锚点滚动避开 `--topbar-h`。
- **原始 HTML 与图片**：文档源里手写的 HTML（导入或源码模式输入）**不执行、不解析**，按纯文本显示，源码模式保留原文（与粘贴的 HTML 区分——后者入库前已转成 Markdown）。`attachment:` 图片从本地附件缓存取 Blob（加载占位/失败重试）；`http(s)` 外链图默认显示「外部图片 · 点击加载」+ 域名占位，点击后才加载（`referrerpolicy="no-referrer"`、`loading="lazy"`）；文档源里的 `data:` 图片拒绝。
- **粘贴管线（v3，P0 基础集）**：编辑器 `paste` 事件读取顺序 = ① 站内 MIME `application/x-note+json`（还原 Markdown 与 `doc:`/`note:`/`attachment:` 引用）→ ② 剪贴板图片文件（走既有 `image-process` + 附件上传 → `attachment:<id>`）→ ③ `text/html` 走白名单转换 → ④ `text/plain`（保留换行、URL 不自动链接）→ ⑤ 不处理。转换流程：`DOMParser` 惰性文档（不挂载、不执行脚本、不加载图片）→ 白名单遍历（元素映射：h1–h6、p/div/br、strong/b、em/i、s/del/strike、code/pre、ul/ol/li、任务列表、blockquote、table/thead/tbody/th/td、a[href]、img、hr、figure/figcaption、dl/dt/dd、details/summary；video/audio/iframe/embed/object 只留标题+URL 文本；script/style/noscript/template/meta/link/svg/canvas/form 控件丢弃）→ mdast → Markdown 字符串。**丢弃全部** `style`/`class`/`id`/`data-*`/`on*`/`srcset`/`ping`/`srcdoc`；来源兜底：仅 `<span>` 的加粗/斜体/删除线/`pre-wrap` 内联样式按语义映射（覆盖飞书、语雀、Word、Notion 常见写法），其余样式（颜色/字号/字体/对齐/背景）一律丢弃。表格合并单元格展开为左上角内容 + 空位并提示「复杂表格已展开」，>20 列或行列不齐降级逐行文本不丢字；嵌套列表 >6 层拍平保留文本。转换纯函数放 `apps/web/src/domain/docs/paste.ts`，编辑器只做 `components/docs/editor/pasteAdapter.ts` 适配，不引第三方 DOM 清洗依赖。
- **粘贴降级与边界**：`⌘⇧V` / `Ctrl+Shift+V` 永远按 `text/plain`；代码块内（含行内代码标记内）一律纯文本。粘贴的 `data:image/*` 按 `base64 → Blob → image-process → 附件上传 → attachment:<id>`，单张 ≤5MB、单次 ≤20 张、合计 ≤20MB，超出跳过并保留 `![alt]` 占位；`http(s)` 外链图不自动下载，保留 `![alt](https://…)` 并给一次轻提示；其它 scheme 只留 `alt`；非图片文件按文件名纯文本插入。HTML 原文 >2MB 或转换结果 >100k 码元或图片超限：不静默截断，粘贴点上方一行提示原因 + 「粘贴为纯文本」动作；转换结果为空自动退回 `text/plain`；整次粘贴（含批量图片）在撤销栈中是一步；不弹 Toast，降级提示 2s 内输入即消失。`text/plain` 看起来像 Markdown 时不自动解析（避免代码片段误转），P1 给「转为 Markdown / 粘贴为 Markdown」动作。
- **复制（v3）**：文档内复制（`⌘C`/右键）一次性写三种格式：`text/plain` = 选区 Markdown 源；`text/html` = 无 `style`/`class`/脚本/外部图片请求的语义 HTML（h2–h6、ul/ol、blockquote、pre>code、table、a、strong/em/del）；`application/x-note+json` = `{ markdown, docId, refs }` 用于粘回本应用还原内链与附件 id。表格额外写 TSV；代码块只写纯代码 + 无样式高亮 HTML；`attachment:` 图在外部 HTML 写 `alt` 文本（不泄露本地 id），`doc:`/`note:` 链接写可读标题；粘回本应用优先站内 MIME，丢失时走 HTML 转换并接受内链退化为普通文字。卡片↔文档：文档复制到卡片去格式为纯文本，卡片复制到文档为 `[摘要](note:<id>)`（沿用主方案 §4）。
- **无障碍与视觉边界**：表格横向滚动容器 `role="region"` + `tabindex="0"`；任务列表复选框只读；提示块 `<aside>` + 语义标签且颜色只用既有/派生令牌；代码块复制用 `role="status"` 文案「已复制」2s 还原；文档新增角色令牌走 `tokens.ts` 派生并进对比度测试；文档页 `main` 唯一 `h1`、正文标题下移一级、`e2e/a11y.spec.ts` 覆盖阅读/编辑态 0 serious/critical。
- **安全回归**：恶意样本（`<script>`、`<img onerror>`、`javascript:` 链接、`data:text/html`、SVG `onload`、`<style>@import`、表单）断言输出 Markdown 中不含任何 HTML 属性、事件处理器与脚本，永不进入编辑器文档模型；卡片粘贴行为保持不变。

## 备选与否决理由
- 存储或渲染粘贴进来的 HTML：破坏「Markdown 唯一事实源」，并重新打开 XSS/样式注入面；否决。
- 用 `dangerouslySetInnerHTML` + 成熟 HTML 渲染器（markdown-it/marked 输出字符串）：安全边界弱于 mdast→React，且与编辑器 mdast 边界分裂；否决。
- 引入 `sanitize-html` / `DOMPurify` 等运行时依赖做清洗：违反「不新增运行时依赖须审批」且增加包体与不可控配置面；自写白名单遍历是纯函数、可测、体积小；否决（确需时另立 ADR）。
- 粘贴继续一律纯文本：ADR-0049 已撤销；文档从飞书/网页迁入不可用；否决。
- 粘贴时自动下载外链图片：打开即产生外部请求，泄露阅读行为；否决（保留链接，点击后加载）。

## 兼容性与后果
- v3.0 §7「渲染安全」条目回写（卡片轻标记渲染保持不变，文档管线与粘贴/复制规则并入）；§1.1/§8 已分别由 ADR-0049/0050 回写粘贴范围与测试门。
- 首屏 JS ≤200KB / CSS ≤15KB 不变：渲染器、编辑器、`docs.css`、KaTeX 均按需 chunk（目标阈值在 ADR-0052 锁定）；新增运行时依赖（unified/remark 系列、lowlight）随 ADR-0052 一并人工批准并锁 catalog。
- 粘贴只产出 Markdown 文本，不改变本地库/协议结构；卡片粘贴与渲染零行为变化。

## 验收与回滚
- M67-01 渲染/安全单测与 axe；M67-03 粘贴/复制 golden 语料（飞书片段、Word 段落、Notion 表格、GitHub README、合并单元格表、嵌套/任务列表、`data:` 图）与恶意样本全绿；粘贴 1MB HTML ≤150ms；E2E 真实剪贴板事件。
- 回滚：粘贴管线可退回「一律纯文本 + `text/plain` 复制」而无需改数据模型；阅读管线独立于存储与同步，关闭文档路由即完全停用。