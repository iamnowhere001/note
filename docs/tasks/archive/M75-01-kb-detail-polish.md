# M75-01 · 知识库细节打磨（对标语雀）：大纲序号与回顶、继续阅读与位置恢复、版式微调

何时读我：实现/评审知识库大纲、继续阅读、总览/知识库页/文档页视觉细节时。上游：[knowledge-base-optimization.md](../../design/knowledge-base-optimization.md) §3（P1-2、P1-3）；依赖：M71-01、M71-02、M71-03。

## 目标

把优化方案里尚未落地的 P1 两项做完，并对三屏做一轮细节打磨，不改数据模型、协议、路由与运行时依赖：

1. **大纲序号与回到顶部（P1-2）**：大纲一级条目用 CSS 计数显示 `1. 2. 3.`（不改标题文本与 slug）；大纲底部加「回到顶部」按钮（滚动超过一屏出现，点击平滑回顶，`prefers-reduced-motion` 直接到位，无标题不渲染）；折叠按钮换成与文档树一致的箭头图标。
2. **继续阅读与阅读位置恢复（P1-3）**：打开文档写 `docs_last_read`（`local_meta`，仅本机）；同一文档且 `updatedAt` 未变时恢复阅读位置，内容已变则回顶部；总览头部下方显示单行「继续阅读：文档标题 · 知识库名」，目标已删/在回收站时不渲染。
3. **细节打磨**：文档图标入口去虚线框改为安静按钮；文档顶栏操作按钮与知识库首页头统一为圆形描边；阅读态列表行距收紧；知识库切换器每行显示文档数；左栏搜索清空按钮改图标；知识库首页头改网格，描述跨满整行（窄屏不再被操作按钮挤成窄列）；总览视图切换收进「全部知识库」小节头；触屏隐藏 `⌘J` 键帽；编辑态空正文显示占位提示。

## 非目标

不做协作/分享/评论/权限锁/发布；不改数据模型、同步协议、首屏预算与运行时依赖；不改斜杠菜单、选区工具条、编辑器保真契约；不做知识库自定义分组（P2）；不重新加回总览过滤输入框。

## 验收标准（可测）

- [x] 大纲一级条目带 CSS 计数序号、二级不加号；滚动超过一屏出现「回到顶部」，点击回到顶部；无标题时不渲染该按钮；折叠按钮为箭头图标且 `aria-expanded` 正确。
- [x] `continueReadingTarget` 单测：目标文档/知识库已删或不存在返回 null，存活时返回目标；`kbView` 与 `docsCopy` 单测通过。
- [x] 打开文档→滚动→回总览出现「继续阅读」；点击回到文档并恢复阅读位置；编辑保存后再点「继续阅读」回到顶部；删除文档后总览不出现该入口。
- [x] 总览视图切换在「全部知识库」小节头内且 `aria-label` 为「视图切换」；切换器菜单每项显示文档数；左栏搜索有内容时显示图标清空按钮。
- [x] 知识库首页头在 390px 下描述跨满整行；文档顶栏按钮与首页头同为圆形描边；编辑空文档显示占位提示；浅/深/390px 截图人工复核无溢出。
- [x] E2E：`docs-polish.spec.ts` 新增用例通过；既有 `docs-tree` / `docs-editor` / `docs-writing` / `docs-history` / `docs-assets` / `docs-import` 通过；`pnpm verify` 全绿。

## 涉及文件（预期）

`apps/web/src/components/docs/{DocsOutline,DocPage,DocsOverview,DocsRail,DocsMenu,DocEditor}.tsx`、`apps/web/src/components/docs/editor/DocEditor.tsx`、`apps/web/src/domain/docs/kbView.ts`（含测试）、`apps/web/src/design/docsCopy.ts`（含测试）、`apps/web/src/styles/docs.css`、`e2e/docs-polish.spec.ts`、`docs/design/knowledge-base-optimization.md`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮。风险：阅读位置恢复要避开 `heading` 锚点跳转与编辑自动保存引起的 `updatedAt` 变化（只认打开时的 `updatedAt`）；`docs_last_read` 只写 `local_meta`，不得触碰文档行。

## 实际改动与偏差

改动：大纲最浅一级 CSS 计数序号 + 滚动一屏后「回到顶部」；打开文档写 docs_last_read（仅 local_meta）并在内容未变时恢复阅读位置，总览新增「继续阅读」入口；总览视图切换移入小节头、切换器显示文档数、搜索清空改图标、首页头网格化、文档顶栏圆钮统一、编辑空正文占位与列表行距收紧。
偏差：「内容已变回顶」以打开文档时的 updatedAt 为准（同一次会话内编辑后离开，下次进入回到顶部）；阅读位置只在卸载时写一次 local_meta，滚动中仅记内存 ref；大纲序号只作用于大纲里最浅的一级（正文常用 ##）。
验证：pnpm check、verify:guards、文档系列 E2E 26 条（含新增 docs-polish 2 条）、pnpm verify 通过；1440 浅/深与 390px 截图人工复核无溢出。
