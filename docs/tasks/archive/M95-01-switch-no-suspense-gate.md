# M95-01 · 页面切换去 Suspense 揭示节流：过渡更新 + 可预取视图 + 意图/空闲预取

档位：L

何时读我：在 `apps/web/src/app/lazyViews.ts` 新增/调整懒加载视图，或排查「侧栏切换页面慢半拍、闪占位」时。

## 背景与痛点
- 生产构建 3000 条笔记实测：首次进入任意懒加载视图约 340ms（统计页 486ms）。时间线显示 fallback 3ms 即出现、分块 26ms 下完、页面帧正常且无长任务，内容却要等到约 304ms 才呈现：React 19 在 fallback 已提交后按约 300ms 节流重试揭示；设置弹窗（`fallback={null}`）同一套 lazy 只要 42ms。
- 懒加载分块只在点下导航时才请求，首次打开还要叠加分块下载与模块求值；`React.lazy` 无法预取（即使提前 `import()` 仍会挂起）。

## 目标
1. `React.lazy` 换成可预取的 `createLazyView`：模块已就绪时同步渲染不挂起；未就绪才抛加载 Promise。
2. hash 路由更新放进 `startTransition`：新分块未就绪时保留旧页面，不闪「正在载入…」占位。
3. 意图预取：指针悬停 / 聚焦 / 触摸带 `data-view-prefetch` 的入口（侧栏各视图、统计卡、设置、回收站、冲突、首页胶囊/那年今日）立即加载分块。
4. 空闲预取：桌面端全量；Web 端只预取轻量视图（统计 / 知识库 / 设置留给意图）；`saveData` 或 2g 网络不预取；每个空闲槽只预取一个，失败静默。
5. `e2e/bench.spec.ts` 新增「页面切换」基准：3000 条笔记下记录首开 / 复开耗时，并断言切换过程不出现载入占位。

## 非目标
不改任何视图的渲染内容与数据口径；不引入 keep-alive；不拆 echarts / docs 分块（M95-03 / M95-04）；不改路由解析与 URL 格式。

## 拆解与依赖
| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 可预取懒加载工厂与单测（挂起 / 预取幂等 / 失败重试 / 失败抛错） | `app/lazyView.ts`、`app/lazyView.test.ts`、`app/lazyViews.ts` | vitest 4 例 | 无 |
| 2 | 预取计划与空闲调度（平台策略 / 省流量 / 逐槽 / 取消 / 失败隔离） | `app/viewPrefetch.ts`、`app/viewPrefetch.test.ts` | vitest 7 例 | 步 1 类型 |
| 3 | 过渡路由 hook + 预取 hook + 入口标记 | `app/useHashRoute.ts`、`app/useViewPrefetch.ts`、`App.tsx`、`SideNav.tsx`、`Sidebar.tsx`、`SidebarTopics.tsx`、`HomeView.tsx` | typecheck + `critical-path` / `settings` E2E | 步 1、2 |
| 4 | 页面切换基准 E2E 与实测对比 | `e2e/bench.spec.ts` | `NOTE_BENCH=1 … bench.spec.ts -g 页面切换` | 步 3 |

## 验收标准（可测）
- [x] 单测覆盖 `createLazyView`（未加载挂起 → 就绪后同步渲染；重复预取复用同一 Promise；失败可重试；失败后抛错不无限重试）与 `scheduleIdlePrefetch`（逐槽、取消、失败隔离、空计划），`pnpm test` 通过
- [x] 切换任意懒加载视图不再出现 `p.empty-state[role="status"]` 占位（bench 用例断言 cold + warm 均无 fallback）
- [x] 4x CPU 降速 + 3000 条笔记：首次进入统计 486→约 56ms、知识库 345→约 40ms、学习 341→约 60ms、其余轻量视图 340→约 35–69ms；基准复开轻量中位数 < 200ms
- [x] Web 端空闲仅预取 `LIGHT_PREFETCH_VIEWS`，桌面端 `FULL_PREFETCH_VIEWS`，省流量返回空计划（单测断言）
- [x] `App.tsx` 不增长：拆出 `useHashRoute` / `useViewPrefetch` 后 572 行 ≤ 基线 578 行；`pnpm verify` 输出 `VERIFY_OK`

## 涉及文件（预期）
新增：`app/lazyView.ts`、`app/lazyView.test.ts`、`app/viewPrefetch.ts`、`app/viewPrefetch.test.ts`、`app/useHashRoute.ts`、`app/useViewPrefetch.ts`
修改：`app/lazyViews.ts`、`App.tsx`、`components/shell/SideNav.tsx`、`components/shell/Sidebar.tsx`、`components/shell/SidebarTopics.tsx`、`views/HomeView.tsx`、`e2e/bench.spec.ts`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险
约 13 文件 / 约 380 行。风险：中低——过渡更新下旧页面短暂保留是预期行为；初始深链仍走 Suspense 占位（首次冷启）。

## 验收证据
- 单测：`apps/web/src/app/lazyView.test.ts`（4 例：未加载抛加载 Promise→就绪后同步渲染、预取与挂起共用一次加载、失败后重试、失败后抛错）；`viewPrefetch.test.ts`（7 例：Web 轻量 / 桌面全量 / 省流量空计划、逐槽预约、取消、同步抛错与异步失败隔离、空计划不预约）；`pnpm --filter @note/web exec vitest run src/app` → 9 文件 43 例通过
- 构建后 4x CPU 降速 + 3000 条笔记（预览服务、侧栏点击）首开：每日回顾 69ms、每周回顾 35ms、随机漫步 39ms、探索利用 60ms、记录统计 56ms、知识库 40ms、回收站 43ms、设置 49ms（优化前 340ms / 统计 486ms）；认知地图首开 322ms 为建图计算，归 M95-02
- 基准 E2E：`NOTE_BENCH=1 pnpm exec playwright test --config e2e/playwright.config.ts bench.spec.ts -g "页面切换"` → `BENCH page-switch cold: 每日回顾=32ms 每周回顾=43ms 随机漫步=47ms 认知地图=87ms 探索利用=39ms 记录统计=60ms 知识库=35ms 回收站=45ms`；暖态 38–79ms；断言 fallback 零出现、暖态轻量中位数 < 200ms，1 passed
- 质量门：`pnpm verify` → VERIFY_OK（21.6s）；`pnpm --filter @note/web build` 通过

## 实际改动与偏差



（收尾时由 close-card 追加）
React.lazy 换成可预取 createLazyView（就绪同步渲染），hash 路由更新进 startTransition 保留旧页；意图预取（pointerover/focusin/touchstart 的 data-view-prefetch）+ 空闲预取（桌面全量、Web 轻量、省流量跳过）；bench 新增页面切换基准断言无载入占位。
