# M105-02 · 全应用 AI 文案统一 + 文档 AI 交互样式打磨

档位：L
何时读我：改文档选区浮条 AI 入口（`EditorOverlays` / `PolishMenuButton` / `DocAskLauncher`）、「AI 改写」浮层（`DocPolishPanel`）、旁注 / 要点抽屉（`DocAskDrawer` / `DocDigestDrawer`）、`styles/docs/doc-ai*.css`，或统一 AI 能力命名（`design/*Copy.ts`）时。上游：ADR-0032 / ADR-0033 / ADR-0058、`docs/design/visual-system.md`、`docs/design/ui-checklist.md`。

## 目标
- 用户可见的「大模型」统一改成「AI」或更自然的说法：文档内「问 AI / AI 改写 / 用 AI 提炼要点 / AI 旁注」，设置与其他入口「AI 增强 / 启用 AI 增强 / AI 批注 / AI 解读 / AI 筛选 / AI 试一试 / 用 AI 写本周一页 / AI 整理」等；历史更新日志与代码注释不追改。
- 打磨反馈截图里的三处文档 AI 入口：选区浮条 AI 按钮、AI 改写浮层、旁注抽屉。

## 非目标
不改 AI 请求 / 缓存 / 权限逻辑，不改模型配置项与协议；不改历史 CHANGELOG、关于页更新日志、历史 ADR 与测试标题。

## 视觉目标
- 参考：现有纸·墨·金语言与 30px 桌面工具栏 / 触控节奏。
  1. 选区浮条 AI 入口与格式按钮同高（30px）、星徽点金、文字墨色，悬停金色水洗；窄屏换行而不裁掉右端入口（不改 overflow，避免裁切下拉菜单）。
  2. 改写浮层：标题「AI 改写」+ 动作小胶囊；加载态金色转环 +「正在改写…」+「先看对比，确认后才替换原文」；关闭改幽灵图标钮；折叠摘要改自绘箭头。
  3. 旁注抽屉：标题 / 关闭 / 纸底引文 / 提示在动作前置；宽 336、padding 20；浅色、深色与 390 宽均无溢出。

## 验收标准（可测）
- [x] 用户可见文案不再出现「大模型」：文档为「问 AI / AI 改写 / 用 AI 提炼要点 / AI 旁注」，其余 AI 入口统一为「AI …」且中英文间有空格
- [x] 选区浮条 AI 按钮与格式按钮同高并带星徽；「AI 改写」下拉四动作与菜单定位不变
- [x] 改写浮层加载态有转环与安全提示；结果 diff / 替换 / 重新生成 / 放弃不变
- [x] 旁注抽屉提示移到动作之前、关闭为图标钮；深浅主题与 390 宽截图自评通过
- [x] 受影响的单测、E2E 与 `verify:guards` 通过

## 涉及文件（预期）
`design/{docAi,llm,llmControl,llmPlayground,relatedAi,walk,weeklyPage,map,annotation,settings}Copy.ts`、`components/docs/{editor/{EditorOverlays,PolishMenuButton},ai/{DocAskLauncher,DocAskDrawer,DocDigestDrawer,DocPolishPanel,DocAskHost}}`、`components/settings/SettingsLlmCacheUsage.tsx`、`styles/docs/doc-ai.css`、新增 `styles/docs/doc-ai-draft.css` + `styles/docs.css`、`e2e/*.spec.ts`（11 个引用旧文案的用例）、`docs/tasks/{README,M105-02-*.md}`、`CHANGELOG.md`

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 文案对照表 + `*Copy.ts` 统一（含空格粘连处理） | `design/*Copy.ts`、`SettingsLlmCacheUsage.tsx` | `pnpm check`、文案单测 | 无 |
| 2 | 文档 AI 组件结构与图标（星徽、关闭图标、加载态、提示前置） | `components/docs/**` | `pnpm check`、文档 E2E | 步 1 |
| 3 | 样式重排与拆分（`doc-ai.css` 661 行 + `doc-ai-draft.css` 275 行；窄屏浮条换行） | `styles/docs/doc-ai*.css`、`styles/docs.css` | `verify:guards`、截图自评 | 步 2 |
| 4 | 同步 E2E 断言的用户可见文案并跑回归 | `e2e/*.spec.ts` | 受影响 E2E | 步 1–3 |
| 5 | 任务卡 + 收尾 | `docs/tasks/**`、`CHANGELOG.md` | `pnpm close-card`、`verify:guards` | 步 4 |

## 规模 / 风险
约 35 文件 / 约 380 行（多数为文案逐项替换）。风险：E2E 大量引用旧标签需逐一核对空格（「清除 AI 批注」「已清除 1 条 AI 批注缓存。」）；同仓有并行未提交改动（worker / 文档引用等），只暂存本卡文件，不混入。

## 实际改动与偏差


（收尾时补）

## 验收证据
- 单测：`apps/web/src/design/llmControlCopy.test.ts`（5 例，新增缓存反馈与读屏名空格：AI 批注 →「清除 AI 批注」「已清除 1 条 AI 批注缓存。」，对读 →「清除对读」）；`pnpm check` 12/12 通过（全仓 typecheck + 单测 + oxlint 999 文件 0 错）；`pnpm verify:ux` 29 例通过。
- E2E：受影响 10 份 spec 共 36 例全绿（docs-ai-polish / docs-ai-selection / docs-ai-digest-qa / settings-llm / settings-llm-controls / settings-llm-playground / llm-annotation / llm-annotation-entries / map-insight-next / notes-ai-related-tags）。
- 截图（`.screenshots/m105-02/`）：`desktop-light-{toolbar,polish-menu,polish-loading,polish-result,drawer,drawer-result}.png`、`desktop-dark-{toolbar,polish-loading,polish-result}.png`、`mobile-light-{toolbar,drawer}.png`。自评：① 浮条「✦ 问 AI」「✦ AI 改写 ▾」与格式按钮同高、星徽点金、390 宽自动换行不裁切；② 改写浮层标题胶囊化、加载态转环 + 安全提示、关闭改幽灵图标、摘要自绘箭头；③ 旁注抽屉提示在动作前、纸底引文 + 幽灵关闭，深浅主题阅读舒适。
- 质量门：`pnpm verify` 全绿（guards / check / test:sync / contract / build / budget 239.2 KB / docs-facts）；`pnpm verify:full` 的 verify 通过、全量 E2E 232 passed / 2 failed（均非本卡：`cohesion.spec.ts:200` 仍点已移除的「每日回顾」设置导航——M105-01 遗留；`docs-editor.spec.ts:407` 为并行会话未提交的新增引用竖线用例，源码模式 `.cm-content` 未出现）。
用户可见的「大模型」统一改为「AI」；文档选区浮条、AI 改写浮层、旁注抽屉完成样式与结构打磨，并拆出 doc-ai-draft.css；受影响 36 例 E2E 与 verify 全绿，verify:full 2 例失败均属并行/遗留改动。
