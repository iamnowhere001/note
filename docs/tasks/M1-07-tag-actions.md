# M1-07 · 标签操作（置顶、编辑名称/图标、移动到…、删除标签）

何时读我：实现/评审此卡时。上游：v3.0 §3.3、§3.9、§3.11；依赖：M1-01、M1-06。

## 目标

在侧栏标签树为每个标签提供「…」操作菜单：置顶/取消置顶、编辑名称/图标、移动到其他标签下、删除标签（可含子标签）。置顶与图标作为标签元数据存入同步 `settings.value.tagMeta`（按规范化 tag key，见 ADR-0007）；改名/移动/删除仍是对正文标签的本地批量改写（先预览受影响卡片，确认后写本地并后台同步）。

## 非目标

- 不改标签解析规则、`filterByTag` 语义与搜索语法。
- 不新增服务端表或协议字段（复用现有 `settings` 同步实体）。
- 不做拖拽排序、自定义颜色/排序权重；不改 flomo 导入。

## 验收标准（可测）

- [x] `readTagMeta/writeTagMeta` 只接受合法条目（`pinned` 布尔、`icon` 1–2 字素且无空白/`#`），损坏值忽略；空元数据删除 `tagMeta` 键。
- [x] `setTagPinned` / `setTagIcon` 切换与清除；`migrateTagMeta` 在改名（精确）与移动（子树前缀）时迁移键；`removeTagMeta` 删除自身/子树。
- [x] `planTagMove`：顶层/父标签移动、子孙标签同步改写且保留大小写、目标已有同名标签按合并处理；禁止移到自身或子孙、同位置返回 `same`、超 4 层/32 字返回 `invalid`。
- [x] `planTagDelete`：只删自身或含子标签；统计受影响卡片数与删除后变空的卡片数；无匹配时 changes 为空。
- [x] `buildTagTree(notes, meta)`：置顶标签在同级排前，节点带 `pinned` 与 `icon`；未置顶保持原排序。
- [x] 侧栏每个标签有「…」菜单（置顶/取消置顶、编辑名称/图标、移动到…、删除标签），键盘可达（Esc 关闭并归还焦点），触屏常显入口。
- [x] 编辑对话框可同时改名称与图标（仅改图标也可保存）；移动/删除先预览受影响卡片数；删除后 Toast 可撤销恢复正文与元数据。
- [x] `pnpm verify` 全绿

## 涉及文件（预期）

`apps/web/src/domain/tags/tagMeta.ts`（新）、`tagActions.ts`（新）、`useTagActions.ts`（新）、`components/TagMenu.tsx`（新）、`components/TagDialog.tsx`（新）、`components/TagTree.tsx`、`components/Sidebar.tsx`、`components/Icon.tsx`、`views/TagView.tsx`、`view.ts`、`App.tsx`、`copy.ts`、`styles.css`、`types.ts`、`docs/adr/0007-tag-metadata-in-settings.md`（新）、`docs/tasks/README.md`、`CHANGELOG.md`、`docs/metrics/agent-log.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：`App.tsx` 已 395 行（≤ 400 红线），标签操作副作用全部放进 `useTagActions`；设置同步无合并语义，冲突时以服务端为准（ADR-0007 记录）。

## 实际改动与偏差

- 新增 `tagMeta.ts`（`settings.value.tagMeta` 读写/置顶/图标/迁移/删除）、`tagActions.ts`（移动/删除计划）、`useTagActions.ts`（副作用与撤销）；侧栏每行新增「…」菜单（`TagMenu.tsx`）与 `TagDialog.tsx`（编辑/移动/删除）。
- `buildTagTree(notes, meta)` 置顶同级排前并带图标；`TagView` 旧改名面板改为统一编辑对话框；`App.tsx` 拆出 `useShortcuts.ts` 保持 ≤400 行；新增 ADR-0007。
- 偏差：未做拖拽排序与自定义颜色；设置同步沿用无合并语义（ADR-0007 已记录）；headless Chromium 冒烟验证置顶持久化、编辑名称/图标、移动、删除+撤销、含子标签删除与刷新持久化。
