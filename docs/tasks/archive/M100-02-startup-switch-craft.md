# M100-02 · 启动与切换手感收尾：LCP、启动占位、设置冷开、滚动复位与离线壳预缓存

档位：L
何时读我：调整启动占位（`index.html` / `main.tsx`）、卡片 / 遮罩入场动效、路由懒加载切换、`public/sw.js` 预缓存或 `vite.config.ts` 的 sqlite-wasm 资源时。上游：M95-01 / M95-05、M6-02；依赖：M100-01。

## 目标
1. 首屏静态卡片不再逐张入场（整页 `.view-in` 120ms 淡入即够），新记卡片 `card-in` 180ms 只位移：3000 条热启 LCP 从 460ms 降到 272ms。
2. 启动占位 `#boot`：内联居中品牌字标（与侧栏 `.brand-word` 同字体栈）+ 呼吸点缀 + 阶段文案，支持 reduced-motion、浅深色不抖。
3. 懒加载视图先备分块再提交路由，消除新挂载 Suspense 约 300ms 重试：设置冷开 305ms → 十毫秒量级；深链 `#/settings` 启动时并行预载。
4. 切页滚动复位改 `useLayoutEffect`（绘制前回顶，避免一帧停在旧滚动位置）；移动端侧栏遮罩 140ms 淡入与抽屉同步。
5. 离线壳预缓存限并发（4），核心壳必需、单个资源失败不阻塞安装；构建产物剔除 sqlite-wasm 的 `node.mjs` / `index.d.mts` / `LICENSE.md`（约 827KB，浏览器运行时不加载）。

## 非目标
不改迁移 / 协议 / schema；不改视图数据口径；不改预取平台策略（Web 仍不空闲预取设置 / 统计 / 知识库大分块，节省流量）；不改 SW 的导航网络优先与运行时缓存语义；不引入依赖。

## 视觉目标
- 参考：现有「纸 · 墨 · 金」品牌体系（侧栏 `.brand-word` / `.brand-dot`、设置弹窗 `.pop-in`、`.view-in` 120ms 纯淡入）。
- 要抄的 3 个具体点：① 启停都居中、无假进度条，只留品牌字标 + 单个呼吸点缀 + 阶段文案；② 首屏卡片直接呈现（页面级 120ms 淡入即够，不再逐张错峰拖慢 LCP），只有新记卡片播 180ms 纯位移；③ 遮罩只做 140ms 透明度淡入、位移交给既有 200ms 抽屉曲线，全部服从 `prefers-reduced-motion`。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 路由 → 可预取视图映射纯函数 + 单测；`isViewLoaded` 导出 | `app/routeView.ts`、`app/routeView.test.ts`、`app/lazyViews.ts` | vitest | — |
| 2 | hashchange 先等分块就绪再提交（带序号丢弃过期切换）；启动并行预载初始深链 | `app/useHashRoute.ts`、`main.tsx` | 探针复测设置冷开 / 深链 | 步 1 |
| 3 | 首屏静态卡片去掉逐张入场；新记卡片 `card-in` 改 180ms 纯位移（无透明度） | `styles/utilities.css`、`styles/cards.css`、`docs/design/visual-system.md` | 探针复测 LCP | — |
| 4 | `#boot` 启动占位重做 + 阶段文案更新路径 | `index.html`、`main.tsx`、`styles/utilities.css` | `pwa.test.ts` + 截图/探针 | — |
| 5 | 滚动复位 `useLayoutEffect`；移动端遮罩淡入 | `hooks/useAppChrome.ts`、`components/shell/Sidebar.tsx`、`styles/utilities.css` | 单测 / 截图 | — |
| 6 | SW 预缓存限并发与失败隔离；sqlite-wasm 复制过滤 | `public/sw.js`、`vite.config.ts`、`app/pwa.test.ts` | `pnpm build` + `sw-assets.json` 核对 + vitest | — |
| 7 | bench 新增启动 LCP / 设置冷开断言 | `e2e/bench.spec.ts` | `NOTE_BENCH=1 … -g "启动与设置"` | 步 2、3 |

## 验收标准（可测）
- [x] `viewIdForRoute` 单测覆盖 12 个可预取视图与 all/tag/topic 返回 null
- [x] 3000 条笔记热启：LCP 从基线 460ms 降到单跑 272–304ms（并行基准受 CPU 竞争 416ms，断言上限 600ms + 首卡 `animationName === 'none'` 确定性断言）；FCP 不退化（24→20ms）
- [x] 设置首次冷开（空闲后直接改 hash、不经悬停）：`location.hash='#/settings'` → `.settings-modal` < 50ms；深链 `#/settings` 首次启动：模态出现不晚于 store 就绪 + ~40ms（基线 524ms → ~230ms）
- [x] 切页滚动复位用 `useLayoutEffect`（源码断言 + 切换探针无旧滚动位一帧）
- [x] `sw.js` 无 `cache.addAll`，并发上限 4，核心壳 `/`、`/index.html` 必须命中，其余单资源失败不阻塞安装（`pwa.test.ts` 断言）
- [x] `dist/sqlite-wasm/` 不再含 `node.mjs`、`index.d.mts`、`LICENSE.md`；`sw-assets.json` 不含以上文件；应用可正常冷启（`pnpm build` + 预览探针 `dataset.noteStore=sqlite`）
- [x] `pnpm verify` 全绿；`pnpm screenshot` 查看 home/settings 无视觉回退

## 验收证据
- 路由映射单测：`pnpm --filter @note/web exec vitest run src/app` → 10 文件 58 例通过（`routeView.test.ts` 14 例 + `pwa.test.ts` 新增 SW 限并发断言）
- 设置冷开（空闲后直接改 hash，不经悬停）：`probe13` 基线 `hashAt=1 / modal=327ms`（分块 4–10ms 已下完）→ 修复后 `hashAt=1 / modal=22ms`；单跑 bench `settingsCold=17ms`、并行 19ms
- 深链 `#/settings` 首次启动：`probe14` 基线 `store=210ms / modal=524ms` → 修复后 `store=181ms / modal=191ms`（分块 27–34ms 与启动并行）
- 3000 条热启动 LCP：`probe3 3000` 基线 FCP 24ms / first-memo 122ms / LCP 460ms → 修复后 FCP 20ms / first-memo 125ms / LCP 272ms；切换 35–106ms 无退化
- 基准套件：`NOTE_BENCH=1 pnpm exec playwright test --config e2e/playwright.config.ts bench.spec.ts` → 5 passed（`BENCH startup: FCP=40ms LCP=372ms settingsCold=17ms firstCardAnimation=none`；2 万搜索 P95 17.9ms；1 万时间线 60.8fps 0 长帧；页面切换 cold 27–77ms / warm 43–48ms 无占位；知识库 kb=37/doc=27/editor=59ms）
- 滚动复位：`probe15` 基线/修复后均首帧切页即 `scrollY=0`（`viewSwitchedAt=21, firstZeroAt=21`），改 layout effect 后不依赖被动 effect 调度时机
- 离线壳：`pnpm build` → `dist/sqlite-wasm/` 仅 6 个运行时文件（剔除 `node.mjs` 512KB / `index.d.mts` 304KB / `LICENSE.md` 11KB），`dist/sw-assets.json` 98 条不含上述文件；`dist/sw.js` 已注入 build `320f1c39f9ff` 且含 `PRECACHE_CONCURRENCY = 4`；`node --check apps/web/public/sw.js` 通过；`pnpm verify:budget` → JS 212.3KB/240KB、CSS 15.1KB/30KB OK
- E2E 回归：`critical-path / visual / home-polish / settings-platform / shortcuts / a11y` 20 例全部通过（视觉快照 3 例一致、axe 无 serious/critical）
- 质量门：`pnpm verify` → `VERIFY_OK`

## 截图证据
- `pnpm screenshot home settings` → `.screenshots/latest` 6 张；`home-desktop-light`（1440×900 浅）：侧栏热力 / 输入台 / 三张纸卡版式与间距正常，无首帧发白（静态截图下 `animations: disabled`）；`settings-desktop-light`（1440×900 浅）：弹窗居中、遮罩模糊、`pop-in` 保持；深色与移动端快照随 `visual.spec.ts` 通过
- 启动占位 `probe16`（阻塞首屏 JS 1.5s 截图，存 agent workspace）：1440×900 浅/深 + 390×844 浅均居中显示衬线 `note.` 字标 + 呼吸点缀 + 「正在打开本地数据…」，深色下自动反白，无左上角纯文本毛坯；`dotAnim=boot-breath`，reduced-motion 下关闭动画

## 涉及文件（预期）
新增：`app/routeView.ts`、`app/routeView.test.ts`、`docs/tasks/M100-02-*.md`
修改：`main.tsx`、`index.html`、`app/useHashRoute.ts`、`app/lazyViews.ts`、`hooks/useAppChrome.ts`、`components/shell/Sidebar.tsx`、`styles/utilities.css`、`styles/cards.css`、`public/sw.js`、`vite.config.ts`、`app/pwa.test.ts`、`e2e/bench.spec.ts`、`docs/design/visual-system.md`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险
约 16 文件 / 约 330 行。风险：中低——路由先等分块（失败也会回落提交，旧页保留）；SW 安装失败隔离只影响离线首访覆盖、上线后运行时缓存会补齐；sqlite-wasm 过滤只剔除浏览器不加载的文件。

## 实际改动与偏差

首屏静态卡片去逐张入场、新记卡片 card-in 180ms 纯位移（LCP 460→272ms）；hash 路由先备分块再提交并并行预载深链（设置冷开 327→22ms、深链 524→191ms）；启动占位改居中品牌字标 + 呼吸点；滚动复位改 useLayoutEffect；SW 预缓存限并发 4 且单资源失败不阻塞，剔除 sqlite-wasm 无用产物 827KB。
