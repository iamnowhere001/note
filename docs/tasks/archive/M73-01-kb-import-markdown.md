# M73-01 · 知识库批量导入 Markdown（+ 菜单入口）

何时读我：改知识库左栏「+」新建/导入入口、Markdown 批量导入解析或结果汇总时。上游：[主方案 §9](../../design/knowledge-base-docs.md)、[优化方案 P0-2](../../design/knowledge-base-optimization.md)。

## 目标

- 知识库左栏搜索框右侧的「+」改为菜单：**新建文档**（保留原行为）与 **导入 Markdown**（文件选择器可多选）。
- 一次选择 1~N 个 `.md` / `.markdown` 文件，每个文件生成一篇根级文档（不覆盖已有文档，允许同名），导入后留在当前知识库页面。
- 标题提取顺序：frontmatter `title` → 文首第一个 ATX H1（并将该行从正文移除）→ 文件名去扩展名；frontmatter 原样保留在正文。
- 非 Markdown / 非 UTF-8 / 正文超过 100,000 UTF-16 码元逐文件跳过并汇总原因；不截断、不影响同批其他文件。
- 导入结果用既有结果类 Toast 汇总（E9 允许）：导入篇数 + 跳过数量与原因。

## 非目标

不做文件夹/目录树导入、相对链接/图片改写、`[[标题]]` 双链解析、ZIP 导出导入、其他入口；不改协议、schema、同步与数据库；不新增依赖。

## 验收标准（可测）

- [x] 左栏「+」打开菜单：新建文档走原即时创建并跳转；导入 Markdown 打开多选文件选择器（accept `.md,.markdown`）
- [x] 多文件一次导入：每个文件对应一篇根级文档，允许同名，不覆盖已有文档
- [x] 标题：frontmatter `title`（去引号）优先；否则文首首个 ATX H1 且正文移除该行；否则文件名；超长标题截到 `DOC_LIMITS.docTitle`
- [x] CRLF/CR 归一为 LF、去 BOM；非 Markdown、非法 UTF-8、正文超限逐文件跳过并在结果 Toast 给出原因，其余文件照常导入
- [x] 文案全部进 `docsCopy.ts`（无硬编码中文、无技术错误码）；颜色只用 CSS 变量；文件 ≤ 600 行
- [x] 新增 `domain/docs/importMarkdown.test.ts` 覆盖标题提取、拒绝原因、多文件计划；更新 e2e 文档卡对「+」菜单的点击；`pnpm verify` 全绿

## 涉及文件

`apps/web/src/domain/docs/importMarkdown.ts`（新增 + 测试）、`apps/web/src/hooks/useDocsActions.ts`、`apps/web/src/components/docs/DocsRail.tsx`、`apps/web/src/design/docsCopy.ts`（+ 测试）、`e2e/docs-*.spec.ts`、`e2e/docs-import.spec.ts`（新增）。

## 估时 / 风险

≤ 1 轮；风险：左栏「+」由直接新建改为菜单需同步更新 e2e 选择器；大文件/多文件导入保持逐文件跳过与汇总，不阻塞页面。

## 实际改动与偏差

新增 domain/docs/importMarkdown 纯函数（frontmatter title → 文首 H1 → 文件名；非 Markdown / 非 UTF-8 / 超 100k 码元逐文件跳过）与 useDocsActions.importMarkdownFiles（结果 Toast 汇总）；左栏「+」改为 DocsMenu（新建文档 / 导入 Markdown 多选文件）；文案入 docsCopy；更新 5 个既有文档 E2E 的「+」点击并新增 docs-import E2E。偏差：未做文件夹导入、相对链接/双链改写与空态双入口（非本卡目标）。
