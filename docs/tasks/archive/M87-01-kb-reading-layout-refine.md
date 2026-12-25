# M87-01 · 知识库文档阅读页对标语雀重排（去山寨感）

何时读我：修改知识库文档阅读页 / 编辑器标题 / 文档大纲的布局与排版时。上游：[knowledge-base-docs.md](../../design/knowledge-base-docs.md)、[knowledge-base-optimization.md](../../design/knowledge-base-optimization.md)；依赖：M76-01、M79-01、M71-03。

## 目标

从语雀复制来的长文档在本应用里明显「山寨」：顶栏两行、标题被「添加图标」和按钮挤成三行且居中感、列表段距巨大、大纲扁平带序号且过窄截断、编辑态标题单行截断。按语雀文档页的克制版式重排：

1. **顶栏收口**：`.docs-toolbar` 独占一行（左面包屑、右置顶 / 历史 / 编辑 / 更多）；去掉旧 `.docs-title-row`。
2. **标题区**：`.docs-head` 图标独占一行（无图标时悬停/聚焦浮现「添加图标」），`h1` 占满 760px 正文列并与正文左缘对齐；标题字号 30–38px、行高 1.34。
3. **正文节奏**：16px / 1.8，段距 0.95em，`strong` 600，li 段落不追加段距，h2/h3/h4 = 20/17/16（600）。
4. **大纲**：`buildOutlineTree` 按深度成树，父级可折叠、当前项自动展开祖先，无序号；子级对齐父级文字；宽 224px，<1360px 收起。
5. **编辑态**：标题改自动增高 `textarea`，长标题换行完整显示；编辑器原生 h2–h4 补足字重。
6. **左栏**：知识库切换器 icon → 名称 → arrow；选中项去金色竖条。

## 非目标

不改协议 / schema / 路由 / 依赖；不改知识库首页与目录树；不改数据格式；不动 `docs.css` 既有色板令牌（只调标题字号令牌）。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 大纲成树纯函数 + 单测 | `domain/docs/outline.ts`、`outline.test.ts` | vitest 嵌套/跳跃/祖先 | — |
| 2 | 大纲递归折叠组件与文案 | `DocsOutline.tsx`、`docsCopy.ts` | `docs-polish.spec.ts` | 1 |
| 3 | 页头 / 顶栏 / 图标收口 | `DocPage.tsx`、`DocToolbar.tsx`、`DocIconPicker.tsx` | `docs-editor.spec.ts` | — |
| 4 | 排版、大纲、左栏样式 | `styles/docs.css`、`styles/tokens.css` | 截图 + 对比度单测 | 1–3 |
| 5 | 编辑态标题与编辑器字重 | `DocEditor.tsx`、`styles/docs.css` | `docs-editor.spec.ts` | 3 |
| 6 | 文档与验收 | `docs/design/*`、`docs/tasks/README.md`、`CHANGELOG.md` | `pnpm verify` | 1–5 |

## 验收标准（可测）

- [x] `.docs-toolbar` 单行：面包屑在左、置顶/历史/编辑/更多在右，旧 `.docs-title-row` 不存在
- [x] `.docs-head .docs-title` 占满 `.docs-col` 内宽并与正文左缘对齐；无图标时「添加图标」默认 opacity 0、hover / focus-visible 时出现
- [x] `.docs-outline` 无序号（无 `::before` counter），有子级项含折叠按钮，点击后条目数 4 → 3、再点恢复
- [x] 正文 li 内段距为 0；strong / h2–h4 字重 600；正文 16px 行高 1.8
- [x] 编辑态标题为 `textarea.docs-editor-title`，长标题自动换行不截断，Enter 不换行
- [x] 1440 / 1280 / 390 阅读态与编辑态截图复核无溢出；`<1360px` 大纲收起、正文单列居中
- [x] `pnpm verify` 全绿；`docs-polish` / `docs-editor` / `docs-assets` E2E 通过

## 涉及文件（预期）

`apps/web/src/styles/docs.css`、`tokens.css`、`components/docs/{DocPage,DocToolbar,DocIconPicker,DocsOutline,DocsRail}.tsx`、`components/docs/editor/DocEditor.tsx`、`domain/docs/outline.{ts,test.ts}`、`design/docsCopy.ts`、`e2e/docs-polish.spec.ts`、`docs/design/knowledge-base-{docs,optimization}.md`、`docs/tasks/README.md`、`CHANGELOG.md`

## 估时 / 风险

风险：`.docs-layout` 从三列 grid 改两列 + 顶栏上移，需核对专注模式、查找条、历史 diff 与 1360 断点；大纲折叠状态需在文档切换时重置（新实例仅按 active 自动展开）。

## 验收证据

- `pnpm --filter @note/web exec vitest run src/domain/docs/outline.test.ts src/design/docsCopy.test.ts src/components/docs`：60 passed
- `pnpm verify:ux`：tokens.test.ts 11 + copy.test.ts 17 passed
- `pnpm exec playwright test --config e2e/playwright.config.ts docs-editor.spec.ts docs-polish.spec.ts`：9 passed；`docs-assets.spec.ts`：2 passed（独立复跑）
- `pnpm verify`：VERIFY_OK（guards / docs-facts / check / build / budget 等 14 项全绿）
- 截图 `/tmp/shot-{top,mid,low,edit,icon,1280,mobile}.png`：1440 两行标题与正文左对齐、列表紧凑、嵌套大纲对齐、编辑态标题换行、390 无溢出

## 实际改动与偏差

改动：顶栏收口单行、标题区独立成行并占满正文列、正文/列表/标题节奏对齐语雀、大纲改嵌套可折叠树并移除序号、编辑标题改自动增高 textarea、左栏切换器与选中态去装饰。
偏差：`.docs-editor-toolbar` 在 760px 正文列下仍自然换行（工具按钮 + 模式 + 完成编辑两行），未改其 DOM/交互；`knowledge-base-docs.md` 为满足 520 行上限删去顶部 blockquote 与 `## 0` 之间的空行（Markdown 语义不变）。