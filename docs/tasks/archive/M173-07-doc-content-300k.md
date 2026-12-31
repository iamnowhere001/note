# M173-07 · 知识库文档正文上限提到 30 万字、单张图片上限提到 10MB

档位：M
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：改知识库文档正文字数上限或文档图片单张限额时。上游：用户要求「按 30 万字硬上限改」；限额表见 [知识库文档设计 §5.3](../../design/knowledge-base-docs.md)。

## 目标

- 单篇文档正文上限从 100,000 提到 300,000 UTF-16 码元（约一本书容量），80% 轻提示同步改为 240,000；导入跳过、客户端保存、Zod schema、Worker 校验共用同一常量自动跟随。
- 文档单张图片上限从 5MB 提到 10MB，与附件原图上限（`MAX_ORIG_BYTES = 10MB`）对齐；文案「超过 5MB」改为「超过 10MB」。

## 非目标

不改推送重量 200k / 拉取单页 512KB / 本地历史 2MB / 附件 30 个等其它限额；不改协议字段与同步语义；不做 Markdown 导入的相对图片改写。

## 验收标准（可测）

- [x] `DOC_LIMITS.docContent === 300_000`、`docContentWarnAt === 240_000`；Zod `docPutPayloadSchema` 与 `mutationSchema` 300,000 码元通过、300,001 拒绝，代理对按码元计数
- [x] 导入 Markdown 恰好 300,000 可导入、+1 跳过 `too-large`（用例随常量，无需改逻辑）
- [x] `DOCS_IMAGE_LIMITS.maxSingleBytes === 10 * 1024 * 1024`；超限图片跳过并提示「超过 10MB」
- [x] 文案与设计文档同步：`docsCopy.ts` 三处 30 万字 + 图片 10MB；`knowledge-base-docs.md` / `knowledge-base-docs-experience.md` 限额表
- [x] `@note/core` 93 测试、`@note/worker` `docs-sync.test.ts`、`@note/web` 相关 27 测试通过；e2e 用例已按新阈值更新（本机无 Playwright 浏览器，未实跑）

## 涉及文件

`packages/core/src/doc-constants.ts`、`packages/core/src/docs.test.ts`、`apps/web/src/domain/docs/assets.ts`、`assets.test.ts`、`apps/web/src/design/docsCopy.ts`、`apps/worker/src/docs-sync.test.ts`、`e2e/docs-editor-polish.spec.ts`、`e2e/docs-assets.spec.ts`、`docs/design/knowledge-base-docs.md`、`docs/design/knowledge-base-docs-experience.md`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 实际改动与偏差



正文上限 100,000 → 300,000（80% 提示 240,000），文档单图 5MB → 10MB；限额由 core 常量驱动，导入 / 编辑器 / schema / Worker 自动跟随，文案与设计文档同步。偏差：e2e 未实跑；Worker 与 Web 需同版本发布，否则旧端 push 30 万字文档会被 Zod 拒为 invalid；30 万字文档本地历史（2MB/篇）只留约 2 条，属已知代价。
正文上限 100,000 → 300,000（80% 提示 240,000），文档单图 5MB → 10MB；限额由 core 常量驱动，导入 / 编辑器 / schema / Worker 自动跟随，文案与设计文档同步。偏差：e2e 未实跑；Worker 与 Web 需同版本发布；30 万字文档本地历史只留约 2 条。
