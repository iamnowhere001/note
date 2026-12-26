# M104-08 · 文档 AI 起草：选区润色 / 改写 + 要点插入

档位：L
何时读我：改 `domain/docs/ai/{diff,polish}.ts`、`components/docs/ai/{usePolishLayer.tsx,DocPolishPanel.tsx,DocAskHost.tsx,DocDigestDrawer.tsx}`、选区浮条润色入口与编辑态文末追加（`editor/{PolishMenuButton.tsx,appendAtEnd.ts,EditorOverlays.tsx,WysiwygOverlays.tsx,WysiwygEditor.tsx,useEditorKeydown.ts}`）、`components/docs/{DocPage,editor/DocEditor}.tsx` 或 `design/docAiCopy.ts`、`styles/docs/doc-ai.css` 时。上游：M104-06 选区问 AI 宿主与预览、M104-07 文档要点；方案 v2 §4.3 / §7.5 / §7.6，ADR-0058。

## 目标
- **选区润色 / 改写（起草层·写入类）**：编辑态选区浮条「用大模型看这段」旁新增「用大模型改写」下拉（润色 / 精简 / 扩写 / 改写）→ 首次发送先出预览（共用 `note.llm.notice.doc.v1`）→ 请求 → 选区下方浮层展示原文 / 新文 diff（行级 / 字符级 LCS，删红增绿）→「替换 ⌘↵ / 重新生成 / 放弃 Esc」；只有确认替换才写正文（ProseMirror 事务，可 ⌘Z），不缓存结果，取消 / Esc 无副作用。
- **要点插入**：要点抽屉底部「插入到文末」→ 预览 Markdown 块（`## 文档要点` + 无序列表）→「插入 / 取消」→ 确认后进入编辑态在文末追加（事务可 ⌘Z），取消不写；提示「已插入到文末，可 ⌘Z 撤销」。
- 注册 `doc.polish`（起草层 90s，无缓存），接入开关 / 显示名 / 校样台；总开关或该功能关时选区浮条完全不渲染润色入口。

## 非目标
不改协议与服务端；不做全文生成 / 段落续写（仅选区四动作 + 要点插入）；不写本机缓存；不新增运行时依赖（diff 自实现）。

## 视觉目标
- 参考：纸·墨·金 + M104-07 旁注抽屉语言。
  1. 浮层：白卡阴影，标题「大模型改写 · 动作名」带星徽，diff 纸底内嵌：删段红删除线、增段绿高亮。
  2. 操作行：「替换」主按钮带 ⌘↵ 键帽、「重新生成」线框、「放弃」文字带 Esc 键帽；模型名小灰字。
  3. 390 宽浮层层内换行不溢屏，视口变化后重新夹取；深色下删红 / 增绿 / 主按钮对比一致。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 内核：行级 / 字符级 LCS diff、四动作提示词、≤1200 出站截断、输出清洗校验、要点插入 Markdown 块 | `domain/docs/ai/{diff,polish}.ts`、`design/docAiCopy.ts`（+ 2 test） | 单测 8 例（diff 增删归并 / 超限退化；四动作提示词、资格、截断、输出契约、插入块） | — |
| 2 | 注册与接入：`doc.polish`（起草层、无缓存）、API 包装、开关 / 显示名 / 校样台正文渲染与起草层标签样式 | `domain/ai/{taskRegistry,playground}.ts`、`api/llm.ts`、`hooks/useLlmPlayground.ts`、`design/{llmTaskCopy,llmControlCopy}.ts`、`components/settings/{SettingsLlmPlayground,LlmPlaygroundParts}.tsx`、`styles/settings/llm-controls.css`（+ 测试） | `pnpm check`；注册表 / 校样台展示名测试更新 | 1 |
| 3 | 界面：选区浮条四动作菜单、懒加载润色浮层（预览 / diff / 替换 / 重生成 / Esc / ⌘↵）、编辑态文末追加（所见即所得 + 源码兜底）、自动保存回退修正、样式 | `components/docs/ai/{usePolishLayer.tsx,DocPolishPanel.tsx,DocAskHost.tsx,DocDigestDrawer.tsx}`、`components/docs/editor/{PolishMenuButton.tsx,appendAtEnd.ts,EditorOverlays.tsx,WysiwygOverlays.tsx,WysiwygEditor.tsx,useEditorKeydown.ts,DocEditor.tsx}`、`components/docs/DocPage.tsx`、`domain/docs/autosave.ts`、`styles/docs/doc-ai.css` | 类型 / 守卫 / `pnpm check`；E2E 全流程 | 1、2 |
| 4 | 证据与收尾：新 E2E、既有设置 E2E 计数适配、截图自评、overview 同行更新、任务卡 / CHANGELOG / `close-card` | `e2e/docs-ai-polish.spec.ts`、`e2e/settings-llm-{controls,playground}.spec.ts`、`docs/architecture/overview.md` | `pnpm verify`、`pnpm verify:full`、截图自评 | 1–3 |

## 验收标准（可测）
- [x] 编辑态选中 ≥2 字后浮条出现「用大模型改写」下拉，四动作齐全；`doc.polish` 未就绪（开关关 / 总开关关）时入口完全不渲染
- [x] 首次发送先出预览（发送对象 + 动作 + 片段字数），取消零请求且不记已读；确认后记 `note.llm.notice.doc.v1` 并请求；出站 ≤1200 字，标题 + 选区以资料包裹，注入语句只当资料
- [x] diff 增删着色正确：单行按字符级（`.doc-polish-del` 红删除线 + `.doc-polish-add` 绿高亮）、多行按行级（`+` / `−` 行）；空串 / 超长输出判 `invalid_output` 并给「再试一次」
- [x] 未确认不写入：预览、请求中、放弃 / Esc 均不改正文；「替换」或 ⌘↵ 后才用事务回写正文，⌘Z 可撤回；不写任何缓存键
- [x] 要点抽屉可「插入到文末」：先预览 Markdown 块，取消不写；确认后进入编辑态在文末追加（事务可 ⌘Z），提示已插入；退出编辑后阅读页保留并可刷新恢复
- [x] 注册表 / 校样台（8 个 chips，`doc.polish` 为起草层且结果按正文渲染）与开关页（8 行 = 4 旁注 + 3 洞见 + 1 起草）更新；单测 + E2E + 截图自评；`pnpm check`、`pnpm verify`、`pnpm verify:full` 全绿；无新增依赖

## 涉及文件（预期）
`apps/web/src/domain/docs/ai/{diff,polish}.ts`（+ 2 test）、`design/{docAiCopy,llmTaskCopy,llmControlCopy}.ts`、`domain/ai/{taskRegistry,playground}.ts`（+ 测试）、`api/llm.ts`、`hooks/useLlmPlayground.ts`、`components/settings/{SettingsLlmPlayground,LlmPlaygroundParts}.tsx`、`styles/settings/llm-controls.css`、`components/docs/ai/{usePolishLayer.tsx,DocPolishPanel.tsx,DocDigestDrawer.tsx,DocAskHost.tsx}`、`components/docs/editor/{PolishMenuButton.tsx,appendAtEnd.ts,EditorOverlays.tsx,WysiwygOverlays.tsx,WysiwygEditor.tsx,useEditorKeydown.ts,DocEditor.tsx}`、`components/docs/DocPage.tsx`、`domain/docs/autosave.ts`（+ test）、`styles/docs/doc-ai.css`、`e2e/{docs-ai-polish,settings-llm-controls,settings-llm-playground}.spec.ts`、`docs/architecture/overview.md`、`docs/tasks/{README,M104-08-doc-ai-draft-polish-insert}.md`、`CHANGELOG.md`

## 规模 / 风险
约 31 文件 / 约 1200 行（含测试与 E2E）。风险：行数红线紧（`DocPage` 400、`WysiwygEditor` 400、`DocEditor` 340、`EditorOverlays` 370，均压行保持 ≤400）；浮层与编辑器 Esc / ⌘↵ 作用域用 `.doc-polish-panel` 在 `useEditorKeydown` 避让；diff 大文本超 4M 单元格退化整段删增；替换 / 插入依赖捕获的选区偏移，位置失效时回 `replaceFailed` 不改文档。

## 验收证据
- 内核单测：`src/domain/docs/ai/diff.test.ts` 3 例（单行字符级 / 多行行级与重建 / 超限退化）；`polish.test.ts` 5 例（四动作标签、提示词隔离注入、资格与 ≤1200 截断、输出清洗与正反例、要点插入块）；`taskRegistry.test.ts` 新增 `doc.polish` 1 例（起草层 / 无缓存 / 清洗 / invalid_output）；`llmPlaygroundCopy.test.ts` 展示名 8 项；`domain/docs/autosave.test.ts` 新增 1 例（改回基线丢弃未落库排期）；`pnpm check` 全绿。
- 界面 E2E：`e2e/docs-ai-polish.spec.ts` 2 例——① 四动作菜单 / 首次预览取消零请求不记已读 / 确认后 inline diff 删红增绿 / 未替换前正文不动 / 替换后 ⌘Z 撤回 / Esc 放弃无缓存和副作用；② 要点预览取消不写 → 确认进编辑态文末追加 + ⌘Z 撤回 → 再插入并退出阅读页保留 + 刷新仍在 → 关 `doc.polish` 后选区浮条只剩「用大模型看这段」。`settings-llm-controls.spec.ts`（8 行 = 4 旁注 + 3 洞见 + 1 起草）、`settings-llm-playground.spec.ts`（chips 8、选区润色正文与徽标）回归通过。
- 质量门：`pnpm verify` 全绿；`pnpm verify:full` 全绿（见卡尾 / 提交记录）。

## 截图证据
- `.screenshots/m104-08/desktop-light-polish.png`（1440 浅：选区浮条触发后的润色浮层，red 删除线 / green 高亮 diff + 替换 ⌘↵ / 重新生成 / 放弃 Esc）、`desktop-dark-polish.png`（1440 深：改写动作 diff 与主按钮对比）、`mobile-light-polish.png`（390 浅：浮层重夹取后不溢出）、`desktop-dark-insert.png`（1440 深：要点抽屉底部「将追加到文末」Markdown 预览 + 插入 / 取消）。
- 自评：① 浮层紧贴选区下方、纸底 diff 与按钮层次清楚，不遮挡选中段；② 深色删 / 增色与浅色一致、主按钮可读；③ 390 宽浮层 1.5rem 内边距贴边不溢屏、按钮行可换行；要点插入预览以等宽列表行显示，确认按钮与取消同级。

## 实际改动与偏差


- 实际规模：见 git 提交记录。
- 偏差 1（Esc 避让）：润色浮层通过 `.doc-polish-panel` 在 `useEditorKeydown` 首段避让；同时修复 `DocsAutoSaver.schedule` 在改回已保存内容时未清 pending 导致撤销后退出仍保存旧稿的问题（补单测）。
- 偏差 2（替换实现）：多行改写按硬换行（`hard_break`）拼成行内节点替换选区，跨块选区未展开为块级重排；单行 / 段内替换为主路径。
文档 AI 起草层落地：选区润色 / 改写四动作 + diff 预览确认后替换、要点抽屉插入文末；verify:full 全绿。偏差：Esc 由 useEditorKeydown 按 .doc-polish-panel 避让；自动保存改回基线清 pending 修复。
