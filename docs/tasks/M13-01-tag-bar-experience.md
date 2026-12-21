# M13-01 · 标签栏体验升级（搜索、自定义排序、键盘导航与标签页操作菜单）

何时读我：实现/评审此卡时。上游：参考截图（标签面板搜索/排序/层级展开）与 `docs/design/visual-system.md`、体验不变量 E3/E5/E8；依赖：M1-06、M1-07、M4-05、M4-06。

## 目标

对照参考图把侧栏标签栏从「只能按计数看的静态列表」升级为可检索、可整理、可键盘操作的标签工作区：标签区头部有计数与搜索/排序入口；搜索按段名或路径过滤并保留祖先链、高亮命中、回车直达；排序弹窗支持同级拖拽/上下移动/展开子级/恢复默认并持久化到同步元数据；标签树支持方向键导航、仅在截断时显示的自定义完整路径提示；标签页页头直接提供置顶/编辑/移动/删除菜单；长列表在侧栏中部滚动、回收站常驻底部。

## 非目标

- 不改标签解析规则、`filterByTag` 语义、搜索语法与服务端协议（仍无标签表）。
- 不新增运行时依赖、不改 11 个不变量色值、不改 `scripts/verify/*` 阈值。
- 不做跨父级拖拽移动（移动仍走「移动到…」对话框）、不做标签颜色、不做拼音标签搜索。

## 验收标准（可测）

- [x] `TagMeta` 新增可选 `order`（非负整数）；`readTagMeta` 忽略非法值，`setTagOrders` 重写并清理未列出的 order，`clearTagOrder` 只保留置顶/图标；改名/移动/删除仍按既有迁移/清理逻辑处理 order（`tagMeta.test.ts`）。
- [x] `buildTagTree` 同级排序：置顶在前，其后有 order 的按 order 升序，无 order 的按默认计数倒序/名称排在后面（`tagTree.test.ts`）。
- [x] `tagSort.ts`：默认排序、同级上/下移（越界与跨置顶边界不生效）、拖放仅同级同组、序号导出与结构比较（`tagSort.test.ts`）。
- [x] `tagFilter.ts`：空查询返回 null；按段名/路径匹配（大小写、`#`、NFKC），子级命中保留祖先链且只计命中节点，父级命中保留完整子树；`firstMatchedTag` 按展示顺序取首个命中（`tagFilter.test.ts`）。
- [x] 侧栏标签区头部显示标签总数与搜索/排序按钮；搜索框自动聚焦、Esc 清空/收起、回车打开首个命中、无结果给出空文案；标签列表中部滚动、底部回收站始终可见。
- [x] 标签树支持 ↑/↓/Home/End/→/← 导航（→ 展开或进入子级，← 折叠或回父级）；移除原生 `title`，仅名称截断时显示自定义完整路径提示。
- [x] 「标签排序」弹窗：打开聚焦首个拖拽把手；同级拖拽、上下按钮与把手 ↑/↓ 均可排序；展开子级后单独排序；置顶标签不可被拖到非置顶之后；「恢复默认」与保存生效并跨刷新持久化。
- [x] 标签页页头提供「…」菜单（置顶/编辑名称图标/移动到…/删除标签），复用现有对话框。
- [x] 新增文案全部进 `copy.ts` 并纳入 `copy.test.ts` 必选键；浅/深色与 390px 移动端无横向溢出。
- [x] `pnpm verify` 全绿（含构建与首屏预算）。

## 涉及文件（预期）

`apps/web/src/domain/tags/tagMeta.ts`、`tagSort.ts`（新）、`tagFilter.ts`（新）、`domain/notes/view.ts`、`hooks/useTagActions.ts`、`components/TagTree.tsx`、`TagSortDialog.tsx`（新）、`DialogShell.tsx`（新）、`TagDialog.tsx`、`TagMenu.tsx`、`Sidebar.tsx`、`views/TagView.tsx`、`components/Icon.tsx`、`App.tsx`、`design/copy.ts`、`styles/sidebar.css`、`styles/touch.css`、`docs/adr/0020-tag-order-in-tagmeta.md`（新）、`docs/tasks/README.md`、`docs/README.md`、`docs/architecture/overview.md`、本卡。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：首屏 CSS 预算（当前 14.6KB / 15KB，新增样式需克制）；设置同步无字段级合并（与 ADR-0007 同风险，并发排序以服务端 rev 为准）。

## 实际改动与偏差

侧栏标签栏升级：标签搜索（按段名/路径过滤、保留祖先链、命中高亮、回车直达、空态）、自定义排序弹窗（同级拖拽/上下移动/展开子级/恢复默认，写入 tagMeta.order 并跨刷新持久化，ADR-0020）、标签树方向键导航与仅截断时显示的自定义完整路径提示、侧栏中部滚动且回收站常驻底部、标签页页头「…」操作菜单。；偏差：不做跨父级拖拽（移动仍走「移动到…」）与拼音标签搜索；保存排序会为现有全部标签写入同级 order（新标签默认排在已排序兄弟之后）；未改协议与服务端。；验证：web 单测 52 文件 251 例全过（新增 tagSort/tagFilter 及 tagMeta/tagTree/copy 用例），pnpm verify 全绿（JS 194.5KB / CSS 14.6KB），e2e a11y/cohesion/critical-path/visual 12 例通过，headless 实测浅/深色与 390px 的搜索、排序、拖拽、键盘、置顶边界与刷新持久化。
