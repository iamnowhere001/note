# ADR-0020 · 标签自定义排序扩展 `settings.value.tagMeta.order`

状态：采纳（2026-12-21，用户要求参照截图完善标签栏：搜索、排序弹窗与拖拽排序）

## 背景
ADR-0007 把置顶/图标作为标签元数据存入同步 `settings.value.tagMeta`，并明确「不做拖拽排序」。标签数量增长后（数百个），默认按卡片数倒序无法表达用户心智顺序；参考交互提供「标签排序」弹窗（同级拖拽、展开子级、恢复默认、保存/取消）。标签顺序与置顶/图标一样无法从正文重建，且需要多设备同步与备份携带。

## 决策
- 在 `tagMeta` 条目的可选字段中增加 `order?: number`：非负整数，表示**同一父级兄弟节点内**的顺序（越小越靠前）。`readTagMeta` 对非整数/负数/字符串等非法值静默忽略，未知字段继续忽略；`writeTagMeta` 照旧写回并在无条目时删除 `tagMeta` 键。
- `buildTagTree` 同级排序规则：有 `order` 的按 `order` 升序；无 `order` 的按默认（`totalCount` 倒序、名称）排在已排序标签之后。置顶不参与树内排序（2026-12-22 调整：置顶标签改由侧栏顶部独立「置顶标签」分组展示，树内保持正常顺序）。
- 新增 `setTagOrders(meta, order)`：先清除全部 `order`，再按传入的「key → 同级序号」写入（未列出的标签清除自定义顺序）；`clearTagOrder(meta)` 恢复默认（删除全部 `order`，保留置顶/图标，空条目剔除）。保存排序弹窗时为当前所有标签写入序号；**新标签没有 `order`，默认排在已排序兄弟之后**。
- 排序弹窗只在同一父级内移动（拖拽、上下按钮、把手 ↑/↓）；跨父级移动仍走既有「移动到…」对话框。置顶不影响同级排序与移动边界（2026-12-22 调整）。
- 改名/移动/删除沿用 `migrateTagMeta`（整条迁移，自动携带 `order`）与 `removeTagMeta`；`setTagPinned` / `setTagIcon` 在清理空条目时保留 `order`。

## 备选与否决理由
- 单独新增 `settings.value.tagOrder` 键：与 `tagMeta` 两处维护，删除/改名/移动要同步清理两份数据，容易漏；并入 `tagMeta` 与既有迁移路径一致。
- 全局扁平顺序数组：无法表达多级标签各父级独立排序，重命名/移动需重写数组，冲突面更大。
- 仅存 localStorage：不同步、导出备份丢失，桌面端与 Web 不一致（同 ADR-0007 否决理由）。

## 兼容性与后果
- 旧客户端读到带 `order` 的 `tagMeta` 会按既有 `cleanEntry` 忽略未知字段，仍按计数排序；新客户端读到无 `order` 的旧数据回退默认排序。不升协议版本、不新增服务端表。
- `settings` 无字段级合并（ADR-0006）：多设备并发修改标签元数据（含排序）以服务端 rev 为准，可能丢失一次排序；属偏好级数据，可接受。
- 语义锁定在 `apps/web/src/domain/tags/tagMeta.test.ts`、`tagSort.test.ts` 与 `apps/web/src/domain/notes/tagTree.test.ts` 的中文用例名。
