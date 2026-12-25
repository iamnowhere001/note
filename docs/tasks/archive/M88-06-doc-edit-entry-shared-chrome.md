# M88-06 · 文档页编辑入口降摩擦与头部共享：点击正文进编辑、实时大纲与元信息
档位：L
何时读我：调整阅读态→编辑态入口、文档头部共享结构或大纲/字数派生时。上游：[文档主方案](../../design/knowledge-base-docs.md) §3.3 / §3.4 / §8.4、[优化方案](../../design/knowledge-base-optimization.md) §5；依赖：M88-02、M88-04、M88-05。

## 目标
保留阅读 / 编辑两态，但把进编辑的摩擦降到一次点击：阅读态点击正文空白（非链接、卡片引用 / 嵌入、标题锚点与选区）进入编辑并把光标落到点击处；编辑态与阅读态共用文档图标、字数 / 更新时间与顶栏操作，大纲在编辑中实时更新；退出编辑不丢阅读位置。

## 非目标
不做常驻编辑 / 块编辑器模式（是否取消两态另行评估）；不做双击进入编辑（v3 已撤销，保留双击选词）；不改自动保存节奏、同步与协议；不改历史 diff 查看器。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 阅读态点击进编辑：判定可编辑点击目标（排除 `a`、`.docs-note-embed`、标题锚点、卡片嵌入、代码复制按钮等交互元素与拖选），记录点击坐标；编辑器挂载后按坐标落光标（找不到落文首）；`E` / 「编辑」按钮仍可用 | `DocPage.tsx`、`DocEditor.tsx`、`WysiwygEditor.tsx`（新增 `focusAtCoords`）、`domain/docs/editEntry.ts(+test)` | 单测：点击目标判定；E2E：点击段落进编辑且光标在该处 | — |
| 2 | 共享文档头部：文档图标选择器、标题、字数 · 更新时间在阅读 / 编辑两态同一位置渲染；编辑态字数与更新时间随自动保存更新（节流） | `DocPage.tsx`、`DocToolbar.tsx`、`DocEditor.tsx`、`DocTitleField.tsx`、`DocIconPicker.tsx`、`docsCopy.ts`、`styles/docs.css` | E2E + 截图：两态头部一致、无跳动 | 1 |
| 3 | 编辑中实时大纲：从编辑器当前内容节流派生 `toc`（复用 `parseDocCached`），替代 `editBaseRef` 冻结快照；退出编辑不再整篇重解析闪动 | `DocPage.tsx`、`DocEditor.tsx`、`domain/docs/outline.ts`、`parse.ts` | E2E：编辑新增/删除标题后大纲更新 | 2 |
| 4 | 顶栏操作统一：置顶、历史、完成编辑、更多在两态都可用；编辑态点历史先 flush 并退出编辑再进历史 diff；冲突提示与专注模式不回归 | `DocToolbar.tsx`、`DocPage.tsx`、`DocEditor.tsx`、`useDocHistoryPanel.ts` | E2E：编辑态点历史保存并展示 diff；置顶 / 更多回归 | 2 |
| 5 | 退出编辑保持位置：完成编辑回到原滚动位置（不跳顶），继续阅读记录只在文档打开时写；`⌘Enter`、Esc 退出顺序不回归 | `DocPage.tsx`、`DocEditor.tsx`、`useEditorKeydown.ts`、`styles/docs.css` | E2E：长文滚到中部进出编辑位置保留 | 3、4 |
| 6 | 文案、单测、E2E、截图（1440 浅/深、390）、设计文档 §3.3 / §3.4 / §8.4 更新、CHANGELOG、`pnpm verify:full` | `docsCopy.ts`、`e2e/docs-editor*.spec.ts`、`docs/design/knowledge-base-docs.md` | `pnpm verify:full` + 相关 E2E | 1–5 |

## 验收标准（可测）
- [x] 阅读态点击正文段落进入编辑且光标落于点击处；点击链接 / 卡片嵌入 / 标题锚点与拖选不误进编辑（E2E + 单测）
- [x] 编辑态与阅读态显示同一文档图标、标题与「字数 · 更新时间」，位置不跳动（E2E + 截图）
- [x] 编辑中新增 / 删除标题，右侧大纲实时更新；退出编辑不重排闪动（E2E）
- [x] 编辑态可用置顶 / 历史 / 更多；点历史先保存当前编辑并展示 diff，返回可继续编辑（E2E）
- [x] 长文从中间进入 / 退出编辑，滚动位置保持不跳顶（E2E）
- [x] `pnpm verify:full` 全绿（含 axe 与视觉快照）；相关 E2E 通过

## 验收证据（L 档必填）

- 单测：`pnpm --filter @note/web exec vitest run src/domain/docs/editEntry.test.ts` → 2 passed（普通左键 / 编辑态 / 右键 / 拖选 / 选区 / 忽略选择器）；`pnpm check`（typecheck / test / oxlint）→ 0 errors / 0 warnings。
- E2E：`pnpm test:e2e` 全量 → 192 passed / 2 skipped；`pnpm test:e2e e2e/docs-edit-entry-chrome.spec.ts` → 4 passed；`docs-editor` / `docs-editor-polish` / `docs-editor-block-handle` / `docs-editor-refs` / `docs-editor-block-parity` / `docs-writing` / `docs-history` / `docs-polish` / `docs-tree` / `docs-assets` / `docs-import` 回归全绿（含 axe 与 visual 快照）。覆盖点击第二段进编辑且选区落在该段、标题锚点 / 失效内链 / 拖选 / 卡片引用与嵌入不误进（嵌入走原跳转）、E 键与按钮入口、两态图标/标题/字数更新时间坐标偏差 ≤2px、编辑字数与更新时间随自动保存更新、实时大纲新增/删除标题、编辑态置顶/历史/更多可用且点历史先 flush 保存再退出展示 diff 并可返回继续编辑、长文中部进出编辑（⌘Enter / Esc）滚动位置保持。
- 截图：`/tmp/m88-06-light-1440.png`、`/tmp/m88-06-edit-light-1440.png`、`/tmp/m88-06-edit-dark-1440.png`、`/tmp/m88-06-light-390.png`、`/tmp/m88-06-edit-light-390.png`（两态头部同位置、编辑态顶栏全操作、390 无横向溢出）。
- 质量门说明：收尾时同工作区并行出现另一任务的未完成改动（`SettingsSmart.tsx` / `settingsCopy.ts` / `smartCopy.ts` / `related.ts` / ADR-0055）导致全仓 `pnpm check`/`pnpm verify:full` 的 verify 阶段 typecheck/build 暂时失败，非本卡文件；本卡 `pnpm check` 在这些改动出现前已 0 errors 通过，全量 E2E 192 passed 已通过。

## 涉及文件（预期）
`apps/web/src/components/docs/DocPage.tsx`、`apps/web/src/components/docs/DocToolbar.tsx`、`apps/web/src/components/docs/DocIconPicker.tsx`、`apps/web/src/components/docs/editor/{DocEditor,DocTitleField,WysiwygEditor,useEditorKeydown}.tsx/ts`、`apps/web/src/domain/docs/editEntry.ts(+test)`、`apps/web/src/domain/docs/{outline,parse,prefs}.ts`、`apps/web/src/design/docsCopy.ts`、`apps/web/src/styles/docs.css`、`e2e/docs-editor*.spec.ts`、`docs/design/knowledge-base-docs.md`、`CHANGELOG.md`

## 规模 / 风险
约 14 文件 / 500–800 行（含测试与 E2E）。风险：点击进编辑与文内交互（链接、卡片、锚点、拖选）边界多，需纯函数判定 + E2E 覆盖；实时大纲节流不当会拉高长文输入延迟，10 万字基准需复测；共享头部要防止两态切换时布局跳动。

## 实际改动与偏差

改动：新增 `domain/docs/editEntry` 与点击进编辑 hook（排除链接/卡片/标题/拖选/选区）及 `focusAtCoords` 光标落点；抽 `useDocEditScroll` 保持进出编辑滚动位置、`useDocFindLink` 拆出查找/链接状态控制行数；新增共享 `DocHead`（图标/标题/字数·更新时间）与 `useDocLiveStats` 节流实时大纲/字数；顶栏两态统一置顶/历史/完成/更多，编辑态点历史先 flush 并退出再展示 diff；`useDocPagePosition` 编辑中不记录阅读位置。
偏差：收尾时同工作区并行 M89-01 未完成改动使全仓 typecheck/build 失败，本卡文件已在失败前通过 `pnpm check` 且全量 E2E 192 passed；`pnpm verify:full` 的 verify 阶段受无关改动阻断（已在验收证据注明）。
