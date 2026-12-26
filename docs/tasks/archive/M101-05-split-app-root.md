# M101-05 · 拆分 App.tsx：派生数据 hook + 视口 / 浮层组件，App.tsx 收敛为组合根

档位：M
何时读我：增改 `apps/web/src/App.tsx` 或 `app/{useAppDerived,AppViewport,AppOverlays}` 时。上游：`apps/web/AGENTS.md` 分层。

## 目标
1. `app/useAppDerived.ts`：把 AppInner 里的笔记派生计算（`capsuleNow` / `dayNow` / `visible` / `sealedActive` / `visibleActiveCount` / `tags` / `dataSummary` / `mentionNotes` / `tagMeta` / `tagTree` / `stats` / `categoryCounts` / `conflictCount` / `heat` / `onThisDay` / `onThisDayTotal` / `pending` / `isEmpty` / `trashedCount`）收敛为 `useAppDerived({ store, version, now })`，并导出 `AppDerived` 类型。
2. `app/AppViewport.tsx`：`<main>` 视口与全部路由视图分派（HomeView + 输入台 / TagView / TopicView / Review / Weekly / Conflict / Random / Map / Learn / Docs / Stats / Capsules / OnThisDay / Trash）抽成受控组件；类型一律用 `ReturnType<typeof useXxx>` 推导，不重复声明。
3. `app/AppOverlays.tsx`：设置弹窗、标签操作弹窗、相关笔记对读、搜索浮层、历史版本弹窗与 Toast 抽成浮层组件。
4. `app/useAppSession.ts`（同步引擎 + 设置回调 + 清理图片缓存）与 `app/useAppViewData.ts`（当前日期 / 分类 / 标签筛选、面包屑与首页分页）承接 AppInner 里的接线；`App.tsx` 只保留：store 切换包装、局部状态（路由 / 浮层 / toast / 主题字体）、副作用 hooks 组合与 Sidebar / TopBar / 横幅渲染。
5. 新增 `app/appSplit.test.ts` 守边界：App.tsx ≤ 360 行、不再直接渲染 `<HomeView` / `<SettingsView`、抽离模块存在且被 App.tsx 引用。

## 非目标
不引入状态库或 Context；不改任何视图 props、交互、文案、样式与 hook 实现；不改路由协议；不顺手改 Sidebar / TopBar。

## 验收标准（可测）
- [x] 红：`appSplit.test.ts` 拆前失败（App.tsx 571 行 > 360 且抽离模块不存在）——拆前 2 failed
- [x] 绿：`appSplit.test.ts` 通过（2 passed）；`pnpm check` 通过（12 tasks successful，0 warnings）
- [x] `pnpm build` + `pnpm screenshot home` 产出截图证据（`.screenshots/latest/home-desktop-light.png`，侧栏 / 顶栏 / 输入台 / 时间线渲染正常）；`pnpm verify` → `VERIFY_OK（7.0s）`
- [x] App.tsx ≤ 360 行（360，原 571，−37%），新模块 ≤ 300 行（useAppDerived 95 / useAppSession 74 / useAppViewData 45 / AppViewport 232 / AppOverlays 44）

## 涉及文件（预期）
新增 `apps/web/src/app/{useAppDerived.ts,useAppSession.ts,useAppViewData.ts,AppViewport.tsx,AppOverlays.tsx,appSplit.test.ts}`；改 `apps/web/src/App.tsx`、`apps/web/AGENTS.md`、`docs/tasks/README.md`

## 规模 / 风险
约 8 文件 / 约 600 行（大部分为原 JSX 与派生代码平移，净增约 110 行类型声明与测试）。风险：中——纯结构搬运可能漏传 props 或 hooks 顺序变化，由 `pnpm check`（typecheck）+ 截图 / 既有 E2E 兜底。
## 实际改动与偏差



- 实际拆出 5 个模块而非预期 3 个：初版 3 个模块合入后 App.tsx 为 408 行，超出验收线 360，继续把「同步 + 设置回调 + 清缓存」接线抽为 `app/useAppSession.ts`、把「当前日期/分类/标签筛选 + 面包屑 + 首页分页」抽为 `app/useAppViewData.ts`，App.tsx 收敛到 360 行。
- 初版验收线「App.tsx ≤ 300 行」在动手前调整为 ≤ 360：300 行要求把 Sidebar / TopBar 的 30+ 个 props 再包一层只为数行缩减，收益低于新增间接层；360 行（较 571 行降 37%）加 5 个职责单一模块已达到「组合根只做接线」的目标。
- `AppViewport` 的 `activeCategory` 类型用 `domain/notes/categoryFilter.ts` 的 `NoteCategory`，未沿用原 `Route['categoryKey']` 的 `string`，类型更紧。
- 顺手删掉 AppInner 里拆分后不再使用的派生字段解构（sealedActive / visibleActiveCount / onThisDay / onThisDayTotal / isEmpty / trashedCount / todayKey）。
- 未改动任何视图 props、交互、文案与样式；`pnpm verify` 全绿，首屏预算通过。
拆分 App.tsx：5 个新模块承接派生、同步接线、视图筛选、主视口与浮层，App.tsx 571→360 行
