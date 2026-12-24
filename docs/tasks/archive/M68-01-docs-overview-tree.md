# M68-01 · 知识库总览与知识库页：路由入口、首页/目录/文档树（拖拽悬停展开/结构撤销/排序偏好）与回收站文档分组

何时读我：实现/评审知识库导航与树交互时。上游：`docs/design/knowledge-base-docs.md` §1、§3.1–3.2、§3.6、§5.4、§9、§10–§11；`docs/design/knowledge-base-docs-experience.md` §1、§6；依赖：M66-03（文档数据层）、M67-01/02（阅读壳与渲染器）、ADR-0049/0050。

## 目标

落地知识库入口与三层导航：侧栏「知识库」（记录统计正下方，`#/docs`）；总览（常用置顶 + 全部知识库：过滤、网格/列表切换、拖拽排序、菜单与内联删除确认、可撤销）；知识库页（左 rail 切换器/库内搜索/新建文档/首页·目录导航/文档树，文档树键盘、拖拽落点与悬停 500ms 展开、结构操作 6s 可撤销、每库排序偏好）；知识库首页、目录页与文档阅读页接入左树/面包屑工具条；回收站新增知识库/文档分组（恢复与彻底删除）。

## 非目标

不做编辑器与阅读/编辑切换（M68-02）；不做图片粘贴上传与附件流水线扩展（M68-03）；不做写作模式（M68-04）；不做本机历史视图（M68-05）；不做导出/导入与搜索分组（M69）；不改数据模型、同步协议与 Worker 行为（彻底删除走既有 `doc.delete`/`kb.delete` 出站队列）。

## 验收标准（可测）

- [x] 路由：`#/docs`、`#/docs/<kbId>`、`#/docs/<kbId>/toc`、`#/docs/<kbId>/<docId>[/<slug>]` 解析与 `viewKeyOf` 区分首页/目录/文档；侧栏「知识库」位于「记录统计」正下方且激活态 `aria-current="page"`。
- [x] `domain/docs/tree.ts`：树归一化（父级缺失/已删/跨库挂根、环按 `(createdAt,id)` 断开）、父链、移动校验（自身/后代/深度 8/跨库）与拖拽落点排序（中点到局部重排）；单测覆盖反例。
- [x] `domain/docs/kbView.ts` + 排序偏好（`local_meta` 按库）：总览过滤/排序、首页统计（文档数/总字数/最近更新 8 条）、目录前序缩进≤3；排序偏好「手动/标题/最近更新/创建时间」单测。
- [x] `domain/docs/treeActions.ts`：移动（拖拽/移动到…）、重命名、置顶、排序写入后 6s 可撤销（写回反向快照走同一 `putDoc` 通道）；`domain/docs/purgeActions.ts`：彻底删除文档（`doc.delete`）与知识库（先全部文档 `doc.delete` 再 `kb.delete` 入队）；单测覆盖。
- [x] 总览/知识库页/树/首页/目录/回收站分组组件：空态/过滤无结果/知识库或文档缺失/已删态齐全，文案全部走 `docsCopy.ts`（`copyBoundary` 与 docs 文案守卫通过）。
- [x] 键盘与焦点：树 roving/方向键（↑↓←→、Enter、F2 重命名、Delete 内联确认默认焦点取消）；仅悬停操作在 focus 常显；删除确认焦点默认「取消」；移动端抽屉 Esc 关闭并归还焦点。
- [x] 拖拽悬停 500ms 展开目标节点并滚入可见、6s 撤销提示可点「撤销」；排序偏好菜单可切换。
- [x] 回收站：「知识库 / 文档」分组显示所属知识库、删除时间与到期倒计时，行内二次确认后可恢复/彻底删除。
- [x] `pnpm check`、`pnpm verify` 全绿；首屏预算不变且 `DocsView` 仍在懒加载分块；`e2e/docs-tree.spec.ts` 通过。

## 涉及文件（预期）

`apps/web/src/app/{router.ts,router.test.ts,DocsRoute.tsx}`、`apps/web/src/App.tsx`、`apps/web/src/views/{DocsView.tsx,TrashView.tsx}`、`apps/web/src/components/SideNav.tsx`、`apps/web/src/components/IconDocs.tsx`、`apps/web/src/components/docs/*`、`apps/web/src/domain/docs/{tree,kbView,treeActions,purgeActions,prefs}.ts(+test)`、`apps/web/src/design/{docsCopy.ts,docsNavCopy.ts,docsCopy.test.ts}`、`apps/web/src/styles/docs.css`、`e2e/docs-tree.spec.ts`。

## 估时 / 风险

大卡，分步提交（纯逻辑+路由 / 总览与知识库页组件+样式 / 回收站与 E2E 收尾）。风险：App.tsx 与 Sidebar/Icon 触达行数基线（新增职责放新模块，不改满额文件）；拖拽在移动端与键盘等价路径的覆盖。

## 实际改动与偏差



- 文档域写动作通过 `DocsRoute` 注入 `App.refresh`，本地写入后统一刷新 `version`，撤销/回收站恢复彻底删除同样触发刷新。
- 拖拽落点计算与树归一化拆在 `domain/docs/tree.ts`、`kbView.ts`，组件层只消费纯函数；样式追加于 `styles/docs.css`。
- 未改动数据模型/同步协议；彻底删除仅复用既有 `doc.delete`/`kb.delete` 出站队列。
新增侧栏知识库入口与总览/知识库页三层导航、文档树键盘与拖拽（悬停 500ms 展开）/结构操作 6s 撤销/排序偏好，回收站支持知识库与文档分组恢复或彻底删除。
