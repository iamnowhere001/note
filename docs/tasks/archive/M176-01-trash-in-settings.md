# M176-01 · 回收站并入设置 › 数据：笔记、知识库与文档共用一处回收

档位：L
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：改动回收站入口、设置「数据」分组、回收站清理逻辑或文档已删除态时。上游：[ADR-0029](../../adr/0029-trash-purge.md)、[视觉规范](../../design/visual-system.md) §5.16、[知识库文档](../../design/knowledge-base-docs.md) §9。

## 目标

回收站不再占侧栏入口或独立路由页面，改为设置弹窗「数据」分组内的「回收站」分区；删掉的笔记、知识库与文档都在同一处恢复、彻底删除或一次清空。旧深链 `#/trash` 与新深链 `#/settings/trash` 均直达该分区；文档已删除阅读态补「去回收站」入口。

## 非目标

不改笔记 / 文档 / 知识库的 30 天保留与软删语义，不改同步协议 / schema / Worker，不改 `note.delete` / `doc.delete` / `kb.delete` 出队顺序，不新增依赖。

## 视觉目标

- 参考：设置弹窗现有纸面分组与知识库纸卡；抄 3 点：① 顶部合计条用发丝下边线收住「待清理」与「清空回收站」，不做第二张大卡；② 笔记与知识库与文档分组共用 `settings-group-head` 衬线小标题；③ 文档行左侧圆角图章（知识库金底 `IconBook` / 文档灰底 `IconList`）与右侧描边操作，移动端操作换行右对齐。
- 版式：`#/settings/trash` 右栏内为「合计 / 清空确认条 → 笔记分组 → 知识库与文档分组」，空态为圆形 `IconTrash` 徽记 + 一句去向说明；沿用设置弹窗的焦点归还与 Esc（嵌套确认条 `preventDefault` 只取消自身）。
- 细节：所有颜色 / 间距 / 圆角走 `tokens.css` 令牌；新增 `styles/settings/trash.css` 零新增零散 px；深色与 390 宽均不横向溢出。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 路由与设置导航：新增 `trash` 分区（数据组末尾），`#/trash` 兼容落设置；移除独立 `trash` 视图与侧栏入口 | `domain/prefs/settingsNav.ts(+test)`、`app/router.ts(+test)`、`app/routeView.ts(+test)`、`app/lazyViews.ts`、`app/viewPrefetch.ts`、`domain/prefs/navGroups.ts(+test)`、`components/shell/SidebarTopics.tsx`、`Sidebar.tsx`、`app/AppViewport.tsx` | 单测 / `pnpm check` | — |
| 2 | 回收站面板：`SettingsTrash` 承接笔记列表、封存卡、清空确认；`TrashDocs` 改为设置分组与图章行；清空同时清理笔记 + 知识库 / 文档 | `components/settings/SettingsTrash.tsx`（新）、`components/docs/TrashDocs.tsx`、`domain/docs/trashView.ts(+test)`、`views/SettingsView.tsx`、`components/settings/SettingsRail.tsx`、`App.tsx`、`design/{copyTemplates,trashCopy,copy.test}.ts` | 单测 / 组件测 | 1 |
| 3 | 文档已删除阅读态「去回收站」入口直达 `#/settings/trash` | `components/docs/KbPage.tsx`、`design/{docsCopy,docsCopy.test}.ts`、`styles/docs/doc-page.css` | E2E `docs-tree` | 1 |
| 4 | 样式迁移：新 `styles/settings/trash.css`，删除 `views/TrashView.tsx`、`styles/trash-actions.css` 与旧回收站规则 | `styles/settings.css`、`styles/settings/trash.css`（新）、`styles/views.css`、`styles/docs/page-chrome.css` | guards / 截图 | 2 |
| 5 | E2E 与文档：旧路径回归 + 设置回收站新用例 + 截图 / `ui:audit` | `e2e/{trash,docs-tree}.spec.ts`、`scripts/e2e-affected-lib.mjs`、`docs/design/*`、`CHANGELOG.md`、本卡 | `pnpm verify` + 受影响 E2E | 1–4 |

## 验收标准

- [x] 设置弹窗「数据」分组末尾出现「回收站」分区；侧栏不再有回收站入口；`#/trash` 与 `#/settings/trash` 都打开设置 › 数据 › 回收站（`aria-current="page"`）
- [x] 回收站同一处显示笔记、知识库与文档：合计行「待清理：N 条笔记、N 篇文档、N 个知识库」、两组分组与文档行图章正确；`TrashDocs` 行内确认 Esc 只取消确认
- [x] 「清空回收站」确认文案列出笔记与知识库 / 文档数量，确认后两类同时清空并进入空态；单卡恢复 / 彻底删除与旧用例一致
- [x] 文档已删除阅读态显示「去回收站」并直达设置回收站；浅 / 深 / 1440×900 / 390×844 截图核对与 `ui:audit` 无新增 serious / critical

## 验收证据

- **单测**：`pnpm --filter @note/web exec vitest run src/domain/prefs/settingsNav.test.ts src/domain/prefs/navGroups.test.ts src/app/router.test.ts src/app/routeView.test.ts src/design/copy.test.ts src/design/docsCopy.test.ts src/domain/docs/trashView.test.ts src/components/shell/Sidebar.test.ts` → 8 文件 74 例全过（含 `#/trash` → settings / trash 分区、`trashLedgerText` 与混合清空确认文案、文档计数不重复计库入回收站）。
- **E2E**：`pnpm test:e2e trash.spec.ts docs-tree.spec.ts usability-polish.spec.ts experience.spec.ts settings-data.spec.ts` → 33 例通过；新增 `trash.spec.ts`「回收站收进设置 › 数据」覆盖侧栏无入口、笔记 + 文档同处、清空确认含两类并同时清空、`#/trash` 深链直达；`docs-tree.spec.ts` 覆盖已删文档「去回收站」→ `#/settings/trash`。
- **构建与守卫**：`pnpm check` 绿（1349 例）、`pnpm verify:guards` 绿、`pnpm --filter @note/web build` 绿（首屏 JS 209.5 KB / 240 KB）。
- **视觉**：`.screenshots/m176-01/` 含 `trash` / `trash-menu` / `trash-clear` / `settings` 的浅 / 深 / 移动截图，以及带知识库文档的 `docs-trash-{desktop-light,desktop-dark,mobile-light}.png`；390 宽文档行操作换行不溢出。

## 实际改动与偏差



- 清空回收站从只清笔记扩为同时清理笔记 + 知识库 / 文档（`purgeTrashDocs` 接入）；副本确认文案按 `trashClearConfirmText({ notes, docs, kbs })` 组合，旧 `trashClearConfirmText(number)` 调用保持原输出。
- 删除 `views/TrashView.tsx` 与 `styles/trash-actions.css`，旧规则迁入 `styles/settings/trash.css`（全部走令牌）；`TrashDocs` 标题改用设置分组样式，去掉文档内 emoji 前缀改为图章图标。
- 文档已删除态原先只有「回到首页」，按知识库设计文档 §3.3 补齐「去回收站」入口。
回收站并入设置 › 数据 › 回收站：笔记、知识库与文档共用一处，旧 #/trash 深链兼容，文档已删态可直达。
