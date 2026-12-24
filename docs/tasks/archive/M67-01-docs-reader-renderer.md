# M67-01 · 阅读渲染器：mdast 管线 + React 映射 + 代码高亮/复制/提示块/表格/图片/链接安全 + docs.css 基础排版

何时读我：实现/评审知识库文档阅读渲染器时。上游：`docs/design/knowledge-base-docs.md` §3.3、§7、§10–§11；`docs/design/knowledge-base-docs-experience.md` §6；依赖：M66-03（文档数据层）、ADR-0051/0052（已批准 unified/remark/lowlight 依赖）。

## 目标

建立文档阅读管线：`Markdown → remark-parse → mdast → remark-gfm / remark-math → 本地插件（标题 slug/大纲、链接分类）→ React 元素树`（零 `dangerouslySetInnerHTML`），实现代码高亮与复制、提示块、表格滚动容器、外链图片点击加载、附件图片占位/重试、URL 白名单、原始 HTML 纯文本降级；新增 `docs.css` 基础排版与语法高亮令牌；最小文档阅读壳按需懒加载（不进首屏）。

## 非目标

不做知识库总览/页/树/侧栏入口（M68-01）；不做 Milkdown 编辑器与写作模式（M68-02/04）；不做卡片引用/嵌入、文档内链跳转、大纲滚动高亮（M67-02，本卡只产出 TOC 数据与锚点 id）；不做 KaTeX/Mermaid（P1）；不把渲染/编辑器依赖引到首屏、packages/core、sync、local-db。

## 验收标准（可测）

- [x] `domain/docs/markdown.ts` 纯函数：解析出 mdast + TOC（slug 保留中文/NFKC/去标点/重复 `-2`）、链接分类白名单（`http/https/mailto/note/doc/attachment`，其余只显示文本）、标题纯文本提取、raw HTML 纯文本降级。
- [x] `components/docs/` React 映射：标题（正文 h1→h2 下移）、段落、强调/删除线/行内代码、列表/任务列表（只读 `disabled`）、引用/提示块 `> [!NOTE]` 等（`<aside>` + 语义标签，未知类型按引用）、表格（横向滚动 `role="region"`）、代码块（语言标签 + lowlight 动态高亮 + 复制 `role="status"` 文案 2s 还原 + 失败退化纯文本）、图片（`attachment:` 本地解析/加载/失败重试；`http(s)` 点击后加载占位 + `referrerpolicy="no-referrer"`；`data:` 拒绝）、外链 `target="_blank" rel="noopener noreferrer"`、脚注/数学源降级；全模块无 `dangerouslySetInnerHTML`。
- [x] 单测：Markdown 源/安全样例（`<script>`、`<img onerror>`、`javascript:`、`data:text/html`、SVG、原始 HTML 标签按文本渲染）、链接分类、slug/TOC、节点渲染结构（`renderToStaticMarkup`：外链图片点击前无 `<img src=http…>`、任务列表 checkbox disabled、表格 region 可聚焦、提示块 aside、代码块语言标签、恶意内容不生成 script/事件属性）。
- [x] `styles/docs.css` 由最小文档阅读壳按需注入（`?inline`，离开即移除，不进首屏 CSS）；令牌新增 `--code-*`、`--docs-h2/h3/h4`、`--docs-title-size` 且进 `tokens.test.ts` 对比度。
- [x] 最小文档阅读壳 `DocsView`（仅直链 `#/docs/:kbId/:docId`，`lazyViews` 懒加载，按路由 key 重置；含标题/元信息/阅读器）用于渲染验收；总览/知识库页/树/侧栏入口留给 M68-01。
- [ ] 浏览器 E2E / axe / 浅深移动视觉快照：需真实文档数据与产品入口（树/新建），M68-01 接入入口后补；本卡以渲染结构单测 + 安全样本覆盖。
- [x] `pnpm check`、`pnpm verify` 全绿；`verify:budget` 入口闭包不含 DocsView / 渲染器 / lowlight，首屏仍远低于新阈值 240KB / 30KB。

## 涉及文件（预期）

`pnpm-workspace.yaml`、`apps/web/package.json`、`apps/web/src/domain/docs/markdown.ts(+test)`、`apps/web/src/components/docs/{Markdown,MarkdownBlocks,MarkdownInline,CodeBlock,DocImage}.tsx`、`apps/web/src/components/docs/hast.ts`、`apps/web/src/styles/docs.css`、`apps/web/src/styles/tokens.css`、`apps/web/src/design/{docsCopy.ts,tokens.ts,tokens.test.ts}`、`apps/web/src/views/DocsView.tsx`、`apps/web/src/app/{router.ts,lazyViews.ts}`、`apps/web/src/App.tsx`、本卡与索引。

## 估时 / 风险

大卡：分 3 个提交（依赖+纯解析/令牌 / 组件+样式 / 最小阅读壳+路由与测试）。风险：remark/lowlight 体积与动态语言加载、React 渲染测试环境（node + `renderToStaticMarkup`）、原始 HTML 与 `data:` 图片安全回归。

## 实际改动与偏差



（收尾时填写）
完成 mdast 解析/TOC（components/docs/parse.ts）、React 映射（Markdown/MarkdownBlocks/MarkdownInline/CodeBlock/DocImage/hast）、docs.css 与角色令牌；最小 DocsView 直链懒加载路由（App 抽 DocsRoute 保行数）、verify:budget 增加入口懒加载边界断言（首屏 199.5KB/240KB、CSS 14.8KB/30KB；DocsView chunk 50.1KB）。；偏差：以自写结构视图与现有 remark 管线解析 mdast，渲染测试用 renderToStaticMarkup；E2E/axe/视觉快照未跑（待 M68-01 入口与种子数据）；文档内链解析与大纲渲染留 M67-02。
偏差：验收未勾 1 项（--force 收尾，未勾项见验收清单）
