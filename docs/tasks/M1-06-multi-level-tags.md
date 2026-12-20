# M1-06 · 多级标签（层级树、父级聚合与子标签导航）

何时读我：实现/评审此卡时。上游：v3.0 §3.3、§3.6（侧栏「标签列表可展开层级」、`#父/*` 筛选）；依赖：M1-01。

## 目标

把已有的 `#a/b/c` 解析能力补成完整的多级标签体验：侧栏按层级树展示并可展开/折叠；点击父级前缀（哪怕它本身不是标签）可浏览该标签及其子标签下的卡片；标签页显示面包屑、子标签入口与「含子标签 / 仅此标签」切换。

## 非目标

- 不改标签解析规则（仍为最多 4 层、32 码点）与 `filterByTag` 的精确/`/*` 语义。
- 不改搜索语法、重命名/合并的「只改精确匹配标签」语义。
- 不改 flomo 导入解析；不做标签拖拽排序。

## 验收标准（可测）

- [x] `buildTagTree`：由 `#a/b/c` 自动补齐前缀节点；`selfCount` 为精确匹配卡片数、`totalCount` 为自身+子孙去重卡片数；按 `totalCount` 倒序。
- [x] 同一卡片同时含 `#a` 与 `#a/b` 时，父节点 `totalCount` 只计 1 次；已删除卡片不计入。
- [x] `filterByTag(notes, 'a/*')` 对「仅作为前缀存在」的 `a` 也返回子孙卡片。
- [x] 侧栏树：顶层默认展开、更深层默认折叠；激活标签的祖先链自动展开；点击父节点进入 `#/tags/<key>`。
- [x] 标签页：有子标签时默认「含子标签」聚合，可切「仅此标签」；显示面包屑与直接子标签入口；叶子标签不显示切换。
- [x] 重命名面板提示「只改写这个标签本身，不影响子标签」。
- [x] `pnpm verify` 全绿

## 涉及文件（预期）

`apps/web/src/domain/notes/view.ts`、`view.test.ts`、`components/TagTree.tsx`（新）、`components/Sidebar.tsx`、`components/Icon.tsx`、`views/TagView.tsx`、`App.tsx`、`copy.ts`、`styles.css`、`docs/tasks/README.md`、`CHANGELOG.md`、`docs/metrics/agent-log.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：`App.tsx` 已 392 行，注意 ≤ 400 行红线；树节点聚合计数需按卡片去重。

## 实际改动与偏差

- 新增 `buildTagTree` / `findTagNode` / `tagAncestors`（`view.ts` + `tagTree.test.ts`）与 `TagTree` 组件；侧栏树顶层默认展开，父级计数为子树去重合计。
- `TagView` 改为自行计算范围（含子标签 / 仅此标签），新增面包屑、子标签胶囊、重命名范围提示与空态文案；`App.tsx` 传 `tagTree` 与当前节点。
- 偏差：侧栏去掉原「前 40 个标签」硬截断（改为顶层树 + 折叠）；未改解析上限与 `filterByTag` 语义；浏览器冒烟（headless Chromium）验证了树展开、父级聚合 3 张、切「仅此标签」1 张与面包屑导航。
