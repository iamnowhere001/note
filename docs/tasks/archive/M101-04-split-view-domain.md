# M101-04 · 拆分 domain/notes/view.ts：格式 / 文本派生 / 标签树 / 搜索四模块 + 稳定出口

档位：M
何时读我：增改 `apps/web/src/domain/notes/view*.ts` 的视图纯函数或调整其模块边界时。上游：`apps/web/AGENTS.md` 分层、`docs/architecture/overview.md` §2。

## 目标
1. `domain/notes/view.ts`（530 行 / 41 个导出）职责混杂，按职责拆为 4 个同层子模块：
   - `viewBase.ts`：`NoteView` / `DayFolio` / `DayGroup` 类型、列表基础（`activeNotes` / `sortByCreatedDesc`）与日期时间格式化（`dateKey` / `dayLabel` / `dayFolioOf` / `format*`）；
   - `viewText.ts`：正文字数、标签解析 / 去重缓存与 `splitCardTags`（单文档派生缓存收敛在一处）；
   - `viewTags.ts`：标签计数、多级标签树（`buildTagTree` / `findTagNode` / `pinnedTagList` / `tagAncestors`）、`filterByTag` / `notesOnDate` / `appendTagIfMissing`；
   - `viewSearch.ts`：`parseQuery` / `searchNotes` / `SearchHit`。
2. `view.ts` 保留为稳定出口（分组排序 / 统计 / 月度 / 随机 / 数据概况等小函数 + 对 4 个子模块的显式再导出），53 个导入方与 2 个既有测试零改动；对外导出名与行为不变。
3. 新增架构守卫测试 `domain/notes/viewSplit.test.ts`：4 个子模块可独立导入、`view.ts` 再导出语义不变、每个文件 ≤ 300 行。

## 非目标
不改任何函数实现、缓存口径、排序规则或导出名；不移动调用方 import；不改 `heat.ts` / `stats.ts` / `derivedCache.ts`。

## 验收标准（可测）
- [x] 红：新增 `viewSplit.test.ts` 在拆分前失败（子模块不存在）
- [x] 绿：`viewSplit.test.ts` 通过；`view.ts` 对 4 子模块的再导出与拆分前导出一致
- [x] `pnpm --filter @note/web test`（含 `view.test.ts` / `tagTree.test.ts`）全过；`pnpm check` 通过
- [x] `view.ts` 与 4 子模块均 ≤ 300 行；`pnpm verify` → `VERIFY_OK`

## 验收证据
- 红：拆分前 `vitest run src/domain/notes/viewSplit.test.ts` → 1 failed（找不到 `./viewBase.ts`）
- 绿：拆分后 `viewSplit.test.ts` 2 + `tagTree.test.ts` 8 + `view.test.ts` 30 全过（40 passed）
- 行数：view.ts 122 / viewBase.ts 115 / viewText.ts 98 / viewTags.ts 165 / viewSearch.ts 54（拆分前 530）
- 质量门：`pnpm check` 0 warnings / 0 errors；`pnpm verify` → `VERIFY_OK（共 6.5s）`

## 涉及文件（预期）
新增 `apps/web/src/domain/notes/{viewBase.ts,viewText.ts,viewTags.ts,viewSearch.ts,viewSplit.test.ts}`；改 `apps/web/src/domain/notes/view.ts`、`docs/tasks/README.md`

## 规模 / 风险
约 7 文件 / 约 620 行（其中约 530 行是原文件内容移动，净增仅测试约 60 行）。风险：低——纯拆分 + 再导出；注意 `view.ts` 不能再定义与子模块同名的私有缓存（统一在 `viewText.ts`）。

## 实际改动与偏差

view.ts（530 行 / 41 导出）按职责拆为 viewBase（类型+列表基础+时间格式）/ viewText（字数与标签缓存+splitCardTags）/ viewTags（标签计数、多级树、筛选）/ viewSearch（查询解析与搜索回退），view.ts 保留为稳定出口（分组统计 + 显式再导出），53 个导入方与既有测试零改动；新增 viewSplit.test.ts 锁模块边界与出口覆盖。规模 8 文件 / 约 660 行（净迁移）。
