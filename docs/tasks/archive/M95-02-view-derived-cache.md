# M95-02 · 视图派生计算缓存与分钟时钟按天降噪

档位：L

何时读我：改动认知地图 / 统计 / 每日回顾 / 每周回顾的派生计算，或新增「进入视图就全量重算」的逻辑时。

## 背景与痛点
- 视图每次进入都卸载重挂：认知地图 `buildCognitiveMap` 每次全量建图（3000 条笔记、4x CPU 降速下复开 321ms，其中 267ms 单条长任务，真实约 70ms）；统计页挂载时重算概览 / 热力 / 时段 / 周历等约 10 项派生量。
- `now` 每分钟更新一次并传给大部分视图：停留在地图 / 统计 / 周记 / 回顾页时每分钟整页重算一遍（地图还会重建整张地形）。
- 侧栏与统计页各算一份 `heatmap(visible, …)` 与 `tagCounts(visible)`，同一次使用算两遍。

## 目标
1. 新增按笔记快照数组引用为键的派生缓存 `memoByNotes`（WeakMap，同快照最多 24 键，超出淘汰最旧），笔记变化换新数组自动失效。
2. 认知地图：`cachedCognitiveMap(notes, win, dayNow)` 缓存建图结果；视图改用当天零点 `dayNow`，分钟时钟不再触发重建。
3. 统计页：`statsDerived(notes, dayNow)` 一次产出全部派生量并按快照 + 当天缓存；`cachedHeatmap` / `cachedTagCounts` 与侧栏共用同一份结果；统计页全量改用 `dayNow`。
4. 每周回顾 / 每日回顾：派生计算（周记、周选项、选卡、汇总、问句扫描）改用 `dayNow` 或按快照缓存；分钟时钟只保留给事件时间与相对时间展示。

## 非目标
不改任何统计算法、选卡算法、地图布局与文案；不做跨会话持久化缓存；不拆 echarts / 热力 DOM（M95-03）；不改 App 的分钟时钟本身。

## 拆解与依赖
| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 通用快照缓存 `memoByNotes` + 单测（命中 / 换快照 / 淘汰） | `domain/notes/derivedCache.ts`、`derivedCache.test.ts` | vitest 3 例 | 无 |
| 2 | 统计派生缓存并用进侧栏与统计页，统计页改用 `dayNow` | `domain/notes/statsDerived.ts`、`statsDerived.test.ts`、`App.tsx`、`views/StatsView.tsx` | vitest 4 例 + `stats.spec.ts` | 步 1 |
| 3 | 认知地图建图缓存 + `dayNow` | `domain/map/cognitiveMapCache.ts`、`cognitiveMapCache.test.ts`、`views/CognitiveMapView.tsx` | vitest 3 例 + `map.spec.ts` + bench | 步 1 |
| 4 | 周记 / 回顾按天口径与问句缓存 | `views/WeeklyView.tsx`、`views/ReviewView.tsx` | `weekly.spec.ts` + `pnpm check` | 步 1 |

## 验收标准（可测）
- [x] 快照缓存单测：同快照同键只算一次且返回同一引用；不同键 / 新数组重算；超 24 键淘汰最旧（3 例）
- [x] 统计缓存单测：同笔记 + 同天返回同一对象；结果与直接调用 `computeOverview` / `heatmap` / `tagCounts` 一致；侧栏先算的热力与标签在统计页同一引用；跨天 / 新快照重算（4 例）
- [x] 地图缓存单测：同笔记 + 时间窗 + 当天返回同一张地图且与 `buildCognitiveMap` 相等；时间窗不同各自建图；跨天 / 新快照重建（3 例）
- [x] 4x CPU 降速 + 3000 条笔记：认知地图复开 321→46ms（长任务 267→0ms）；统计派生不再重算（复开剩余 128ms 为 ECharts 初始化与 365 格热力 DOM，转 M95-03）
- [x] 定向 E2E `stats.spec.ts weekly.spec.ts map.spec.ts` 15 例通过；bench 新增「地图复开 < 200ms」断言；`pnpm verify` 输出 `VERIFY_OK`

## 涉及文件（预期）
新增：`domain/notes/derivedCache.ts`、`derivedCache.test.ts`、`statsDerived.ts`、`statsDerived.test.ts`、`domain/map/cognitiveMapCache.ts`、`cognitiveMapCache.test.ts`
修改：`App.tsx`、`views/StatsView.tsx`、`views/CognitiveMapView.tsx`、`views/WeeklyView.tsx`、`views/ReviewView.tsx`、`e2e/bench.spec.ts`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险
约 13 文件 / 约 320 行。风险：低——缓存只存纯计算结果，按不可变快照引用失效；`now → dayNow` 只影响跨天临界时刻，统计 / 周记 / 选卡本身都是按天口径。首开地图仍支付一次建图（约 70ms 真实耗时），同一天内后续进入零重算。

## 验收证据
- 单测：`pnpm --filter @note/web exec vitest run src/domain/notes/derivedCache.test.ts src/domain/notes/statsDerived.test.ts src/domain/map/cognitiveMapCache.test.ts` → 3 文件 10 例通过
- 4x CPU 降速 + 3000 条笔记（生产构建）：认知地图复开 321→46ms、长任务 `[267]`→`[]`；统计复开仍 128ms / 长任务 65ms（来自 ECharts 与热力 DOM，归 M95-03）；其余视图复开 35–46ms
- 定向 E2E：`pnpm exec playwright test --config e2e/playwright.config.ts stats.spec.ts weekly.spec.ts map.spec.ts` → 15 passed（19.9s）
- 基准 E2E：`bench.spec.ts -g "页面切换"` 通过（含新增地图复开断言）
- 质量门：`pnpm verify` → VERIFY_OK（21s 级）；全量 E2E 门（`pnpm verify:full`）在 M95 系列收尾时统一跑

## 实际改动与偏差



（收尾时由 close-card 追加）
新增 memoByNotes 快照缓存；统计页 statsDerived 一次产出全部派生量并与侧栏共用热力/标签；认知地图 cachedCognitiveMap 按笔记+时间窗+当天缓存；统计/地图/周记/回顾派生改用当天零点 dayNow，分钟时钟只留给展示。
