# M121-01 · 官网动效与交互细节打磨

档位：M（单站点 UI 增量，7 个站点/文档文件，约 300 行；需三档截图目检）
何时读我：维护 `apps/site` 官网动效、滚动节奏、导航与索引反馈时。上游：[官网设计方案](../../archive/official-site.md)、[视觉系统](../../design/visual-system.md)、[UI 交付自检](../../design/ui-checklist.md)。

## 目标
- 在「一张安静的纸」上补一层克制的纸张感动效：首屏成组落位、纸面指针微倾、章节进入轻抬、索引金线随章移动、导航当前栏目反馈。
- 打磨展示细节：按钮/文字链箭头 hover、FAQ 展开轻淡入、移动菜单滑入、路线图分层显现；保持克制、不抢内容。
- 先本地验证再重建并部署到 Cloudflare Pages，线上复核 CSP 与控制台。

## 非目标
- 不改文案、信息架构、数据与链接；不新增依赖 / 框架 / 第三方脚本；不改 `apps/web`、Worker、协议。
- 不做滚动进度条、鼠标轨迹光晕、自动轮播、3D 卡片翻转、背景视频与页面加载遮罩。
- 不做全站深色；移动端不引入长滚动 sticky。

## 验收标准（可测）
- [x] 首屏入场成组错落（眉题/标题/正文/操作/纸面/日签），总时长 ≤ 900ms；桌面精细指针下 Hero 纸面轻微跟随并离开复位，触屏与 reduced motion 不启用。
- [x] 章节文案与关键区块进入视口时轻抬淡入一次；章节索引金线平滑移动到当前章；桌面导航当前栏目有金色下划线，移动菜单展开有轻滑入；无 JS 时全部内容立即可见。
- [x] 按钮 / 文字链箭头 hover 位移、FAQ 展开内容轻淡入、路线图框线/文字/箭头随金线分层显现；`prefers-reduced-motion` 下这些动效全部关闭。
- [x] `pnpm --filter @note/site test`、`pnpm --filter @note/site build`、`node apps/site/scripts/shoot-site.mjs`（三档截图 + axe + 键盘菜单 + 无 JS + reduced motion）、`pnpm check`、`pnpm verify` 全绿；JS gzip ≤ 25KB、HTML+CSS+JS ≤ 120KB。
- [x] 重新部署 Cloudflare Pages 后线上 200、CSP 哈希匹配、console 无报错、仅同源请求；Lighthouse 线上 ≥ 95；截图目检通过并记录证据。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 建卡并登记索引 | `docs/tasks/{README,M121-01-site-motion-polish.md}` | 任务卡可被 `close-card` 识别 | 无 |
| 2 | 行为与样式：入场/滚动揭示/指针微倾/索引金线/导航当前栏目 | `src/scripts/paper.ts`、`styles/{base,site,sections}.css` | 站点构建 + 三档截图 | 1 |
| 3 | 体检脚本补新交互断言与等待时长 | `scripts/shoot-site.mjs` | `shoot-site.mjs` 通过 | 2 |
| 4 | 截图目检、axe、Lighthouse、质量门与设计文档回填 | `docs/archive/official-site.md`、截图产物 | `pnpm check`、`pnpm verify`、Lighthouse | 3 |
| 5 | 重建并部署 Pages、线上复核、close-card 与提交 | `apps/site/dist`、任务卡、CHANGELOG | 线上 CSP/console + `close-card` | 4 |

## 实际改动与偏差



- **脚本（`paper.ts` 353 行）**：新增导航当前项映射（记/找→记与找、看→回看、写→知识库、守→数据与部署、开始区清除、更新→更新；rAF 节流、`aria-current="location"`）；章节索引金线 `--marker-y / --marker-h`；桌面精细指针 Hero 纸面微倾（rAF、离开/失焦/媒体查询变化复位）；`IntersectionObserver` 滚动揭示（错峰延迟封顶 130ms，仅 JS 且非 reduced-motion 时加 `reveal-ready`）；保留纸面切换、菜单键盘与路线图观察器。
- **样式**：`base.css` 补箭头 hover 位移、按钮按压缩放与 revealing 基础态；`site.css` 补首屏整组错落入场与日签 `scale` 独立属性入场、纸面 tilt 变量叠在 0.9° 旋转上、折角 hover、索引金线、导航金下划线/移动项金、菜单面板滑入、纸面切换加 scale 与图注延迟 60ms、reduced-motion 全覆盖；`sections.css` 补路线图框线/文字/箭头分层显现（仅 `.js` 下隐藏）、FAQ 标题 hover 与展开淡入、reduced-motion 静态化。
- **偏差**：日签用独立 `scale` 属性动画而非 `transform`，避免覆盖纸面倾斜的 `translate3d` 变量；滚动揭示的目标不是所有历史 DOM 节点，只覆盖 stance / 章节文案与截图 / trust / audiences / start / updates 六组；无新增依赖、无文案和链接变更。首轮线上 Lighthouse 出现无头环境未归因 2s 长任务（性能 66），同环境复跑恢复 98/100/100/100（LCP 0.9s、CLS 0、TBT 20ms）。
- **文档与体检**：`docs/archive/official-site.md` §7.1 动效表与 §7.2 渐进增强说明回填；`shoot-site.mjs` 滚动等待 420→680ms、trust 等待 1050ms，并新增指针微倾/复位、揭示可见、索引金线、导航当前项、路线图分层、FAQ 展开、移动菜单面板动画、无 JS 与 reduced-motion 静态可见断言。

## 验收证据

- **站点测试 / 构建**：`pnpm --filter @note/site typecheck` 通过；`pnpm --filter @note/site test` → 15/15；`SITE_URL=https://note-site-13x.pages.dev pnpm --filter @note/site build` → 2 pages、check-dist 通过；gzip HTML 7.7KB + CSS 7.0KB + JS 2.2KB = 16.8KB（预算 120KB），JS 2.2KB（预算 25KB），最大 AVIF 27.9KB（预算 180KB）；内联脚本哈希 1 个写入 `dist/_headers`。
- **交互体检**：`node apps/site/scripts/shoot-site.mjs` → 通过，无横向溢出 / 控制台错误 / axe serious+critical；断言覆盖 desktop Hero 指针倾斜（`is-tilting` 且 `--tilt-r` 非 0）并离开复位、首章 `.chapter-copy` 与平板/手机章内截图揭示后 opacity=1、索引 `has-marker` 与 `--marker-y`、trust 路线图 box/arrow opacity=1 且导航当前「数据与部署」、start 清除当前项、updates 两列 opacity=1 且导航「更新」、FAQ 展开 opacity=1 且动画名非 none、移动菜单面板动画名非 none、无 JS 时 `revealReady=false` / `revealCount=0` / stance 与 chapter-copy opacity=1 / route box+arrow opacity=1、reduced-motion 下 Hero 标题与日签 `animationName=none` / `revealReady=false` / 路线图完整 / 纸面 transition 0s 且图注 opacity=1。
- **截图目检**：重拍并逐张 Read `.screenshots/site/` 关键三档图（desktop-hero/loop-capture/loop-find/loop-look/trust/trust-aside/start/updates、tablet-hero/loop-capture/trust、mobile-hero/menu/loop-capture/trust/footer）：纸面、日期日签、章内截图无裁切/遮挡；索引金线与当前章编号、桌面导航当前项金下划线、移动菜单与 FAQ 展开后版式稳定；移动端无 sticky 长滚动回归。
- **质量门**：`pnpm check` → 14 tasks successful、oxlint 0 warning / 0 error；`pnpm verify` → `VERIFY_OK`（8.4s，14 步全绿）。
- **线上部署与复核**：`wrangler pages deploy ... --project-name note-site --branch main` 成功（43 文件，新部署 `64a525c2.note-site-13x.pages.dev`）；线上 `https://note-site-13x.pages.dev/` GET 200，canonical 正确，CSP 中 1 个内联脚本 sha256 与 HTML 实际脚本匹配，`/_astro/*.css` 返回 `public, max-age=31536000, immutable`；线上 Playwright 滚动到 `#trust`：console errors 空、第三方请求源空、当前导航「数据与部署」、route box/arrow opacity 均为 1；线上 Lighthouse 移动端复跑 = 98/100/100/100（LCP 0.9s、CLS 0、TBT 20ms）。
官网补了一层纸张感动效：首屏成组落位、纸面随笔微倾、章节滚动轻抬、索引金线与导航当前项跟随阅读位置，FAQ/路线图/移动菜单细节同步打磨。
