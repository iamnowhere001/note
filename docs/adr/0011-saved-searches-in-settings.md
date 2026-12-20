# ADR-0011 · 保存的搜索（主题）存入同步 `settings.value.savedSearches`

状态：采纳（2026-12-20）

## 背景
「主题视图」希望把一次搜索保存为侧栏入口，之后随时打开一个只读查询视图。主题只是「名称 + 查询条件」的偏好数据，不是卡片内容，也无法从正文重建；同时希望多设备与导出备份都能保留，且不改变服务端表结构（v3.0 §6.1：服务端没有派生数据表）。

## 决策
- 在现有 `settings` 同步实体的 `value` 中增加可选键 `savedSearches`：`Array<{ id: string; name: string; query: string; createdAt: number }>`，数组顺序即侧栏顺序。
- 校验：`name` 去首尾空白并压缩连续空白、按码点最多 24 字且不能为空；`query` 同样规范化、最多 120 字，并经 `parseSearchQuery` 至少产生一个条件（自由词 / 标签 / `has:image` / `is:pinned` / `after:` / `before:`）；同一规范查询只保留一条；最多 20 个主题。
- `readSavedSearches` 对损坏条目（缺 id、名称为空/过长、查询无有效条件、重复 id 或查询）静默忽略并截断到上限；空条目在写回时剔除；没有任何主题时删除 `savedSearches` 键。
- 主题写入经 `SyncEngine.setSetting` 复用现有 `setting.put` 同步；导出/导入快照已包含 `setting`，备份自动携带。删除主题用 Toast 撤销（恢复上一份列表），不弹成功提示（E9）。
- 主题视图是只读查询：按保存的查询在本地实时聚合卡片，不移动、不改写任何卡片，不新增服务端表或迁移。
- 路由新增 `#/topic/<id>`（`view: 'topic'` + `topicId`），只是本地 hash 路由，不影响协议。

## 备选与否决理由
- 新增服务端 `saved_searches` 表/字段：违反「服务端没有派生数据表」红线，需要迁移与协议升级。
- 只存 localStorage：设备间不同步、导出备份丢失，桌面端与 Web 行为不一致。
- 直接复用标签或新建卡片类型：主题不改卡片正文，标签表达不了多条件查询，二者语义不同。

## 后果
- `settings` 无合并语义（ADR-0006）：多设备并发改主题列表时以服务端 rev 为准，可能丢失一次主题改名/新增；属偏好级数据，可接受。
- 主题不复制卡片：卡片被删除或正文修改后，主题结果随查询实时变化；主题被删除或失效时显示空态/缺失态，不产生孤儿数据。
- 语义锁定在 `apps/web/src/domain/search/savedSearches.test.ts` 与 `router.test.ts` 的中文用例名。
