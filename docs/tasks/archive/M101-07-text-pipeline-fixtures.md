# M101-07 · 三套文本管线共享 fixtures：笔记富文本 / 文档阅读 / 编辑器支持门

档位：M
何时读我：改 `apps/web/src/domain/rich/richText.ts`、`apps/web/src/components/docs/parse.ts`（含 CJK 标点 PUA 占位）或 `apps/web/src/domain/docs/editorSupport.ts` 时。上游：`docs/architecture/overview.md` §2。

## 目标
1. 新增共享语料 `apps/web/src/domain/text/pipelineFixtures.ts`：同一批 Markdown 片段同时描述三套管线的期望——笔记轻标记（`parseInline` / `parseRich` / `richToPlain`）、知识库阅读（`parseDoc` mdast）、编辑器支持门（`analyzeWysiwygSupport`）；共享标记词汇 `bold / italic / strike / underline / code / link / math / mention`。
2. 新增跨管线一致性测试 `apps/web/src/app/textPipeline.test.ts`：每条语料在三套管线上分别断言；共享子集额外断言笔记与阅读的「行内分段 + 纯文本」一致；分歧项（`__` 下划线 vs 强强调、`*斜体*`、行内代码、链接、`@[摘要](note:)`、数学公式、raw HTML、frontmatter）显式记录各自结果，防止无声漂移。
3. CJK 标点贴边强调（`**“引号”。**后文` 等）作为专门语料覆盖三套管线：阅读侧 PUA 占位 hack、笔记侧定界符查找、编辑器支持门都不得回归。

## 非目标
不改三套管线任何实现（发现真实 bug 先在卡尾记「发现」再决定是否单开卡）；不引入 DOM / jsdom 或新依赖；不测试 Milkdown 真实编辑器实例（vitest 环境是 node，编辑管线只覆盖纯函数支持门与语料契约）。

## 验收标准（可测）
- [x] 红：`textPipeline.test.ts` 先写后跑，在尚未建 `pipelineFixtures.ts` 时失败（模块不存在，vitest 无测试套件失败）
- [x] 绿：`textPipeline.test.ts` 20 passed；`pnpm check` 通过（12 tasks，0 warnings，oxlint 904 文件 0 error）
- [x] 共享子集 9 条语料（加粗 / 删除线 / 反斜杠转义 / 中文标点贴边加粗两型 / 软换行 / 无序列表 / 有序列表）——纯文本 + 行内分段（有声明时）逐字一致；分歧项（`__`、`*斜体*`、`**__一起__**`、行内代码与链接、`@[摘要](note:)`、`$公式$`、callout、raw HTML、frontmatter、块级数学）逐条有显式期望
- [x] `pnpm verify` → `VERIFY_OK（10.1s）`（分层守卫、`copyBoundary` 等不误报）

## 涉及文件（预期）
新增 `apps/web/src/domain/text/pipelineFixtures.ts`、`apps/web/src/app/textPipeline.test.ts`；改 `apps/web/AGENTS.md`、`docs/tasks/README.md`

## 规模 / 风险
约 4 文件 / 约 220 行。风险：低——仅新增语料与测试；若暴露既有管线真实不一致，按现状记录为「显式分歧」并在卡尾注明。
## 实际改动与偏差



- 共享语料 18 条放在 `apps/web/src/domain/text/pipelineFixtures.ts`（纯数据 + 类型，无 import）；适配器与用例在 `apps/web/src/app/textPipeline.test.ts`（app 层，可同时 import 阅读侧 `components/docs/parse.ts` 与 domain 侧函数）。
- 共享子集只比对「纯文本 + 行内分段（两侧都声明 runs 时）」：列表类语料两侧块结构表达不同（`flow`/`list` vs `paragraph`/`list`），只约定纯文本一致，块类型在各条语料里分别断言。
- 第三套管线（Milkdown 编辑器）在 node 测试环境无 DOM，不实例化编辑器：覆盖可纯函数验证的两道契约——`analyzeWysiwygSupport` 支持门（包含 M88-05 提示块放行、数学公式 / raw HTML / frontmatter 降级）与共享语料的编辑侧预期。

## 发现

- 知识库阅读的 `plainText` 对 callout 保留了标记原文（`> [!NOTE]\n> 提示内容` → `[!NOTE]\n提示内容`），字数统计与本地搜索口径会带上 `[!NOTE]`。本卡按现状写成显式期望，未修实现；如需修，另开卡在 `components/docs/parse.ts` 的 `collectPlain` 里跳过 callout 标记行。
新增三套文本管线共享语料（18 条）与跨管线一致性测试：笔记富文本 / 知识库阅读 / 编辑器支持门，共享子集逐字一致、分歧项显式记录
