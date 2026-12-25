# M95-03 · 统计页拆包与延后渲染：ECharts 动态加载 + 首屏外章节延迟挂载

档位：L

何时读我：改动统计页图表、统计页章节结构，或在其他长页面引入大体积图表库时。

## 背景与痛点
- 生产构建里 `StatsView` 分块 573KB（gzip 189KB），其中 564KB 是静态打进视图分块的 ECharts 内核与注册代码；首开统计页要下载、解析并同步初始化两个图表。
- 统计页首屏之外还有月度面板、365 格年度热力、节律、形态、回看等大量 DOM，切换统计页时全部在首帧同步挂载（4x CPU 降速 + 3000 条笔记下复开 128ms，其中 65ms 单条长任务）。
- M95-01 / M95-02 之后统计页剩余的长任务全部来自「ECharts 初始化 + 下方章节 DOM / 布局」，与统计计算无关。

## 目标
1. 把 ECharts 内核与 `echarts.use` 注册拆到 `components/stats/echartsCore.ts`，由 `echartsRuntime.ts` 动态导入；`EChart` 在图表进入视口（提前 240px）后才加载 ECharts 并初始化，加载期间保留同尺寸容器与 `role="img"` + `aria-label`，失败静默。
2. 新增 `components/ui/DeferMount.tsx`：首屏外内容先渲染等高占位，进入视口（提前 400px）或首帧后的空闲槽再挂载；带 `requestIdleCallback` 兜底与 `setTimeout` 回退。
3. 统计页 `stats-sec-time` / `stats-sec-rhythm` / `stats-sec-theme` 三章的子树用 `DeferMount` 包裹，首帧只付「此刻」章节（概览卡、洞察）的成本。
4. 结果：`StatsView` 分块 573KB → 约 33KB，ECharts 独立分块（约 564KB）只在滚动到图表时才取。

## 非目标
不改统计口径、图表配置、配色与交互；不删任何统计章节；不改 ECharts 版本或引入新依赖；不改其他视图的图表（当前仅统计页使用 ECharts）。

## 拆解与依赖
| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | ECharts 注册拆出 + 动态加载器 + `EChart` 视口内初始化（保留 click / resize / option 更新 / 卸载释放） | `components/stats/echartsCore.ts`、`echartsRuntime.ts`、`EChart.tsx` | `pnpm --filter @note/web build` 分块体积；`stats.spec.ts` | 无 |
| 2 | 通用延迟挂载组件 `DeferMount` | `components/ui/DeferMount.tsx` | 统计页 E2E 无滚动断言仍通过（空闲槽补齐） | 无 |
| 3 | 统计页三章子树包 `DeferMount` | `views/StatsView.tsx` | `stats.spec.ts`、`a11y.spec.ts` | 步 1、2 |
| 4 | 4x CPU 降速复测与基准 | `e2e/bench.spec.ts`（复测）、任务卡证据 | 复开 128→57ms、长任务 65→0ms | 步 3 |

## 验收标准（可测）
- [x] 构建产物：`StatsView-*.js` 33.10KB（gzip 9.73KB），ECharts 在独立分块 `echartsCore-*.js`（563.72KB / gzip 189.36KB），统计页首开不再下载 ECharts
- [x] 4x CPU 降速 + 3000 条笔记：统计页复开 128→57ms，长任务 65→0ms；首开 44–50ms
- [x] 图表进入视口才初始化（`IntersectionObserver` + `rootMargin: 240px`），无 `IntersectionObserver` 环境直接初始化；卸载时断开观察、移除监听并 `dispose`
- [x] `stats.spec.ts`（4 例，含月度面板 / 热力 / 节律等首屏外章节的断言，不滚动也应可见）与 `a11y.spec.ts`（2 例）全部通过
- [x] `pnpm verify` 输出 `VERIFY_OK`；`pnpm exec playwright test … weekly.spec.ts map.spec.ts` 无回归

## 涉及文件（预期）
新增：`components/stats/echartsCore.ts`、`components/stats/echartsRuntime.ts`、`components/ui/DeferMount.tsx`
修改：`components/stats/EChart.tsx`、`views/StatsView.tsx`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险
约 7 文件 / 约 190 行。风险：中低——图表延后到视口内初始化，初次滚动到图表时有一次短暂的模块加载（之后缓存）；`DeferMount` 占位高度与真实高度略有差异，挂载瞬间下方内容可能轻微位移；e2e 不滚动也能通过（空闲槽 1.8s 超时兜底 + 400px 预挂载）。

## 验收证据
- 构建分块：`pnpm --filter @note/web build` → `dist/chunks/StatsView-C5AHL-A7.js 33.10 kB │ gzip: 9.73 kB`、`dist/chunks/echartsCore-D7jwKn5g.js 563.72 kB │ gzip: 189.36 kB`（优化前 StatsView 573KB 含 ECharts）
- 4x CPU 降速 + 3000 条笔记（预览服务实测）：统计首开 44ms（仅取 32KB StatsView 分块 + 19KB CSS）；复开 128→57ms、`longTasks: [65]`→`[]`
- 定向 E2E：`pnpm exec playwright test --config e2e/playwright.config.ts stats.spec.ts a11y.spec.ts` → 6 passed（13.6s）；此前 `weekly.spec.ts map.spec.ts` 15 例全过
- 质量门：`pnpm verify` → VERIFY_OK

## 实际改动与偏差



（收尾时由 close-card 追加）
ECharts 内核与注册拆到 echartsCore 动态导入，EChart 进入视口后才初始化；新增 DeferMount，统计页时间/节律/形态三章子树延后到空闲或视口内挂载；StatsView 分块 573→33KB。
