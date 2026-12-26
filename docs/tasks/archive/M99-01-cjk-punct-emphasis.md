# M99-01 · 文档中文标点贴边加粗 / 斜体兼容（阅读与编辑一致）

档位：M
何时读我：改文档 Markdown 行内强调解析、编辑器（Milkdown）remark 插件或中文标点贴边规则时。上游：M67-01 阅读渲染器、M68-02 文档编辑器；[ADR-0051](../../adr/0051-knowledge-base-docs-render-paste.md)、[ADR-0052](../../adr/0052-knowledge-base-docs-editor-writing.md)。

## 目标

CommonMark 的强调贴边规则把中文标点当标点，`**真正的君子……输出者。**先修炼` 这类闭合 `**` 前后紧贴中文标点的写法会在阅读与编辑两处都露出原始星号。让其按 cjk-friendly 规则识别为加粗 / 斜体，同时保持文本、偏移与 Markdown 回写不变，并修复启用 cjk-friendly 序列化后空表格单元格抛错导致表格无法保存的问题。

## 非目标

不新增运行时依赖；不改协议 / 存储 / 路由 / 编辑器 Schema；不改变删除线 `~~`、下划线语法与严格 CommonMark 在纯 ASCII 标点上的行为；不扩展本次问题之外的 Markdown 方言。

## 验收标准（可测）

- [x] 阅读态识别中文标点贴边强调：`**……。**先修炼`、`中文**「引号」**后文`、`*斜体。*后文` 渲染为 `strong` / `em`，标题与纯文本不含星号
- [x] 行内代码与代码块里的 `**代码。**后` 保持原样不解析
- [x] 编辑态同段 Markdown 解析为加粗；切回源码仍为 `**……。**先修炼`（无 HTML 实体转义）；退出编辑后阅读态保持 `strong` 且刷新不丢
- [x] 空表格单元格回归：斜杠菜单插入 3×3 表格保存后阅读态仍渲染为可横向滚动表格
- [x] `pnpm check`、`pnpm verify` 与相关 E2E（`e2e/docs-editor.spec.ts`）全绿

## 验收证据

- 单测：`Markdown.test.ts`「中文标点紧贴强调符号时仍识别为加粗/斜体（与编辑器 cjk-friendly 规则一致）」「行内代码与代码块里的星号和中文标点保持原样」；`pnpm --filter @note/web exec vitest run src/components/docs/Markdown.test.ts` → 25 passed。
- E2E：`pnpm test:e2e e2e/docs-editor.spec.ts --trace=off` → 9 passed，含新增「紧贴中文标点的加粗 Markdown 在编辑器解析为加粗，回写保留原写法并在阅读态生效」与回归「斜杠菜单插入表格…」。
- 真实浏览器自评（1440×900 浅色，Chromium）：编辑态原句显示为加粗且无 `**`；阅读态 `strong` 计数 1、无 `**`；无 pageerror / console error。
- 质量门：`pnpm verify` → VERIFY_OK（guards / check / build / budget / docs-facts 全绿）。

## 涉及文件（预期）

`apps/web/src/components/docs/parse.ts`、`apps/web/src/components/docs/Markdown.test.ts`、`apps/web/src/components/docs/editor/WysiwygEditor.tsx`、`apps/web/src/components/docs/editor/cjkMarkdown.ts`、`e2e/docs-editor.spec.ts`、`CHANGELOG.md`、本卡与 `docs/tasks/README.md`。

## 规模 / 风险

约 7 文件 / 180 行。风险：阅读端用等长 PUA 占位符临时屏蔽 `*` 邻接的 CJK 标点并在 ast 上还原（不改文本长度与位置），需覆盖所有节点字符串字段；编辑端启用 Milkdown 自带 `remarkCjkFriendlyPlugin` 的序列化对缺少 `children` 的节点（空表格单元格）会抛错，已用 `remarkCjkNodeGuardPlugin` 兜底并保留既有表格序列化行为。

## 实际改动与偏差

改动：阅读端解析前把紧贴 * 的中文标点临时换成等长 PUA 占位符、解析后原样还原（文本与偏移不变）；编辑端启用 Milkdown remarkCjkFriendlyPlugin，并加 remarkCjkNodeGuardPlugin 兜住 cjk-friendly 序列化在空表格单元格上抛错。验证：Markdown.test 25 passed、docs-editor E2E 9 passed、pnpm verify VERIFY_OK，1440 浅色真实浏览器截图自评通过。偏差：无新增依赖；删除线 ~~ 与纯 ASCII 标点的严格 CommonMark 行为保持不变。
