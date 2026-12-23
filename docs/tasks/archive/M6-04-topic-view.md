# M6-04 · 主题视图：把一次搜索保存为侧栏入口

何时读我：实现/评审此卡时。上游：ROADMAP M6-04、ADR-0011；依赖：M6-03、M1-07。

## 目标
搜索浮层可以把当前查询存为「主题」（名称 + 查询条件）；主题作为侧栏入口，打开后进入只读查询视图，按查询实时聚合卡片，不移动、不改写任何卡片；支持重命名与删除（删除可撤销），主题经同步 `settings.value.savedSearches` 跨设备同步并随备份携带。

## 非目标
不改协议字段与 SQLite / D1 迁移；不引入服务端存储；主题不增删改卡片；不做主题排序 / 置顶；不做主题内二次编辑或整理。

## 验收标准（可测）
- [ ] `savedSearches.test.ts`：读 / 写同步 `settings.value.savedSearches` 保留其它键、空列表删除键、损坏条目静默忽略；名称 / 查询校验与上限；同一查询去重、数量上限；重命名 / 删除纯函数
- [ ] `router.test.ts`：`#/topic/<id>` 识别为 topic 视图（含编码、非法百分号编码不抛异常、空 id 回落时间线）
- [ ] `SearchOverlay` 有搜索条件时可「存为主题」，名称为空 / 重复给出错误；保存后进入主题视图
- [ ] `TopicView` 只读：卡片不可双击编辑、不显示写操作菜单；空结果显示空态；主题不存在显示缺失态并可返回时间线
- [ ] 侧栏仅在存在主题时显示「主题」分组，含计数与「重命名 / 删除主题」菜单；删除当前主题回到时间线并可撤销
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`docs/adr/0011-saved-searches-in-settings.md`、`apps/web/src/domain/search/savedSearches.ts`（+测试）、`apps/web/src/app/router.ts`（+测试）、`apps/web/src/store/localSearch.ts`、`apps/web/src/hooks/useTopics.ts`、`apps/web/src/domain/search/searchCompletion.ts`、`apps/web/src/components/SearchOverlay.tsx`、`SearchSaveForm.tsx`、`TopicMenu.tsx`、`TopicRenameDialog.tsx`、`Sidebar.tsx`、`MemoList.tsx`、`MemoCard.tsx`、`views/TopicView.tsx`、`App.tsx`、`copy.ts`、`copy.test.ts`、`styles.css`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：主题写入同步 settings 需沿用 ADR-0007 的无合并语义；侧栏在无主题时保持原样，避免影响现有视觉快照。

## 实际改动与偏差

完成：搜索浮层可「存为主题」（纯函数校验名称/查询/去重/上限）；主题存同步 settings.value.savedSearches（ADR-0011），侧栏仅有主题时显示分组与实时计数，支持重命名与删除撤销；#/topic/<id> 进入只读查询视图（MemoCard/MemoList readOnly，无编辑与写操作菜单）。抽离 SearchHighlighted、localSearch、syncStatusText 保持单文件 ≤400 行；服务端与 SQLite 迁移未改；pnpm verify 与 E2E 关键路径/无障碍/视觉快照通过。
