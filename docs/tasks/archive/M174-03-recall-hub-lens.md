# M174-03 · 回看台：五个回看页面共用时间镜头条，侧栏「回看」收敛为单入口

档位：L
成本自报：轮次 8 / 返工 3 / 模型 强
何时读我：改动回看五页的公共壳、时间镜头条、侧栏「回看」入口或回看路由时。上游：[ADR-0065](../../adr/0065-recall-hub-four-nav-groups.md)、[产品体验诊断与迭代方案（2026-12）](../../design/product-ux-plan-2026-12.md) §4.2 / 提案 A；依赖：M174-02。

## 目标

在 `#/review`、`#/weekly`、`#/random`、`#/map`、`#/stats` 五个既有页面顶部共用一条「时间镜头条」（今日 / 本周 / 漫步 / 地图 / 统计，链路互跳、当前项 `aria-current="page"`）；侧栏「回看」组由五项收敛为单入口「回看台」（`#/review`，高亮跟随五个路由）。不新增路由，旧路由、`#/weekly/:date`、旧深链 `#/random/map` 与页面内行为全部保留。

## 非目标

不做新的回看聚合页或新指标；不改回看五页内部内容、选卡与统计口径；不做移动端专项重排（只保证镜头条不换行与触控可达）；不改协议 / schema / 同步 / Worker；不新增依赖。

## 视觉目标

- 参考：现有回看五页的 `.page-head` 眉题（18×2px 金签 + 疏排小字）与 `page.css` 的 `.seg` 紧凑分段、Notion 数据库视图顶栏的「视图签」；抄 3 点：① 纸签等高、横排、间距 2px；② 选中签用底色 `--surface` + `--shadow-xs` 轻凸起 + 底缘 2px 金线；③ 未选签只留字，悬停轻底色，不做按钮描边。
- 版式：镜头条在内容列顶端（与页头同宽、桌面距顶 28px），下方 1px 发丝「桌沿」贯穿整列；其下各页原有 `.page-head` 顶部留白收紧（16px），避免与镜头条形成双标题块。map / stats 页沿用各自版心宽度。
- 细节：当前项 `aria-current="page"` + 金线，不只靠颜色（字重 600 + 凸起）；焦点可见（`--accent-ring` 内描边）；390 宽五签一行可横向滑动不换行，粗指针触控高 44px；`prefers-reduced-motion` 下无位移动效。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 回看视图纯函数与镜头定义：五签路由 / 短标签 / 当前项判定 | `apps/web/src/domain/recall/lens.ts`、`lens.test.ts`、`apps/web/src/design/recallCopy.ts` | 单测 | M174-02 |
| 2 | `RecallLens` 组件 + 样式 | `components/review/RecallLens.tsx`、`RecallLens.test.ts`、`styles/recall-lens.css` | 组件测；截图 | 1 |
| 3 | 五页共用镜头条：AppViewport 统一渲染（随视图宽度）+ 五页引入样式 + 页头留白 | `app/AppViewport.tsx`、五个 views、`styles/recall-lens.css` | 相关 E2E；截图 | 2 |
| 4 | 侧栏「回看」收敛为「回看台」单入口，高亮跟随五个回看路由 | `components/shell/SideNav.tsx`、`Sidebar.test.ts`、`copy.ts` | 单测 / 组件测 | 1 |
| 5 | E2E 收口：五条深链落对应镜头、旧深链 `#/random/map`、镜头键盘可达、既有用例改走回看台路径 | `e2e/recall-lens.spec.ts`（新）、`helpers.ts`（新辅助 `openRecallLens`）、`map.spec.ts`、`walk.spec.ts`、`llm-annotation.spec.ts`、`llm-stop.spec.ts`、`settings-llm.spec.ts`、`tools.spec.ts`、`bench.spec.ts` | `pnpm verify:full` | 1–4 |
| 6 | 证据与收口：截图 / ui:audit / 文档 | 本卡、`docs/tasks/README.md`、`CHANGELOG.md` | `pnpm verify:full` | 5 |

## 规模说明

- **为何不拆**：镜头条、五页共用壳与侧栏单入口是同一个信息架构决策的三个面，拆开会出现「侧栏已收敛但页面没有出口」的中间态。
- **回滚顺序**：先 revert 第 4 步（侧栏回到五项，仍保留四组），再 revert 第 3 步（五页壳），镜头条组件与纯函数独立可留；无数据迁移。
- **每步验证**：纯函数先单测 → 组件静态渲染测试 → 五个回看视图相关 E2E 与 `pnpm ui:audit` → 全量 `pnpm verify:full`。

## 验收标准

- [x] 五条路由 `#/review`、`#/weekly`、`#/random`、`#/map`、`#/stats` 顶部都渲染镜头条，对应签为当前项（`aria-current="page"`），点任一签直达对应路由；旧深链 `#/random/map` 仍落地图且镜头条高亮「地图」
- [x] 侧栏「回看」组只有一个「回看台」入口（→ `#/review`），在五个回看路由上都高亮；回看五页原有 `.page-head` / 关键结构不回归
- [x] 键盘可达：镜头条五签在 Tab 顺序内，Enter 跳转；`e2e/recall-lens.spec.ts` 通过
- [x] 深 / 浅主题 + 1440×900 / 390×844 截图与 `pnpm ui:audit review weekly random map stats` 桌面 0 违规；`pnpm verify`、`pnpm verify:full` 全绿；首屏预算不增

## 验收证据

- **单测**：`pnpm --filter @note/web exec vitest run src/domain/recall/lens.test.ts src/components/review/RecallLens.test.ts src/components/shell/Sidebar.test.ts` → 3 文件 13 例全过（`lens` 4：五签路由、`#/random/map` → map、`#/weekly/2026-12-28` → weekly；`RecallLens` 3：非回看页返回 null、五签与唯一 `aria-current="page"`；`Sidebar` 6：组内顺序「全部笔记 → 回看台 → 知识库 → 思维工具」，侧栏不再出现每周回顾 / 随机漫步 / 认知地图 / 记录统计，回看台单入口在五个回看路由都高亮、离开不高亮）。
- **E2E**：`e2e/recall-lens.spec.ts` 5 例全过——五条深链各自落对应镜头且只有一枚 `aria-current="page"`；点签互跳 + 键盘 Tab / Enter 直达；旧深链 `#/random/map` 与带参 `#/weekly/2026-12-28` 仍落地原页并高亮对应签；侧栏「回看」只剩「回看台」且五个回看路由都高亮、进知识库不亮、无镜头条；非回看页不渲染镜头条 + 每日回顾页 axe serious / critical 为 0。受影响旧用例改走「侧栏回看台 → 页顶镜头签」（`helpers.ts` 新增 `openRecallLens(page, tab)`）：`map.spec.ts`（2 处）、`walk.spec.ts`、`llm-annotation.spec.ts`、`llm-stop.spec.ts`、`settings-llm.spec.ts`，`tools.spec.ts` 导航断言 8 → 4 项，`bench.spec.ts` 8 个切换步骤拆为侧栏 4 项 + 镜头条 4 项、查找范围 `button, a`。
- **全量门禁**：`pnpm verify:full` → `VERIFY_FULL_OK`（verify 全绿 8.7s；E2E 285 passed / 5 skipped；`.metrics/gate.json` 记录 ok）；`pnpm check` 14 任务全过、eslint 0 错；首屏预算 `BUDGET JS 209.1 KB / 240 KB · CSS 17.1 KB / 30 KB`（镜头条样式随五个回看视图懒加载分块，不进首屏）。
- **机检**：`pnpm ui:audit home review weekly random map stats` → 桌面六页全部通过（axe serious/critical 0、无横向溢出）；移动六页通过，命中区提示为存量（home 7 / review 3 / weekly 20 / random 4 / map 6 / stats 13 处，镜头条纸签触控高度 44px 不在其列）。

## 截图证据

`.screenshots/m174-03/`（`pnpm screenshot review --out .screenshots/m174-03`，`pnpm screenshot stats map weekly random --out .screenshots/m174-03`；每页 desktop-light / desktop-dark / mobile-light 共 15 张）。重点查看：review（浅 / 深 / 390 宽）、weekly、map、stats 桌面浅色、random 桌面浅色与 390、map 390、stats 390——五页都在内容列顶端渲染五枚纸签（今日 / 本周 / 漫步 / 地图 / 统计），选中签为 `--surface` 轻凸起 + 2px 金线（深色为深底签 + 金线），下方 1px 发丝贯穿内容列，页头留白收紧不出现双标题块；stats 沿用 696 版心、map 按 1180 版心铺开；390 宽五签一行可滑不换行、无横向溢出；侧栏「回看台」在五页都高亮。

## 涉及文件（预期）

`apps/web/src/domain/recall/lens.ts`（新）、`lens.test.ts`（新）、`apps/web/src/design/recallCopy.ts`（新）、`apps/web/src/components/review/RecallLens.tsx`（新）、`RecallLens.test.ts`（新）、`apps/web/src/styles/recall-lens.css`（新）、`apps/web/src/app/AppViewport.tsx`、五个 `views/*View.tsx`、`components/shell/SideNav.tsx`、`Sidebar.test.ts`、`design/recallCopy.ts`（新，文案未进 `copy.ts`）、`components/shell/SidebarTags.tsx`（新，从 `Sidebar.tsx` 抽出以守住 400 行上限）、`e2e/recall-lens.spec.ts`（新）、`e2e/helpers.ts` 及受影响的既有 E2E（`map` / `walk` / `llm-annotation` / `llm-stop` / `settings-llm` / `tools` / `bench`）、`docs/design/visual-system.md` §8。

## 规模 / 风险

约 16–20 文件、~500 行；风险：改动聚焦首屏壳与样式，需守住首屏预算与 `sidebar.css` 棘轮；旧 E2E 依赖侧栏五个按钮文案，需要同步改为回看台路径并全量回归。

## 实际改动与偏差



- 偏差 1：组件测试文件名按仓库 vitest 约定（`include: ['src/**/*.test.ts']` 不含 `.tsx`）用 `RecallLens.test.ts`，非预期中的 `.test.tsx`。
- 偏差 2：镜头条文案放在新 `apps/web/src/design/recallCopy.ts`（`copy.ts` 按 feature 拆分的既有做法，复用 `COPY.navReview` 等作 title），未改动 `copy.ts`。
- 偏差 3：`docs/design/visual-system.md` §8 样式地图补 `styles/recall-lens.css` 行；`e2e/helpers.ts` 新增 `openRecallLens`；`e2e/bench.spec.ts` 同步改为侧栏 + 镜头条两组步骤（仅 `NOTE_BENCH=1` 跑，随 `verify:full` 跳过）。
- 偏差 4：`verify:guards` 发现 M174-02 提交时被 `format:changed` 整体格式化后的 `Sidebar.tsx` 为 409 行（超 400 行新文件上限）、`RandomView.tsx` 加一行样式 import 后 400 行触线 → 把侧栏「全部标签」块抽成 `components/shell/SidebarTags.tsx`（`Sidebar.tsx` 350 行），`RandomView.tsx` 合并 `view.ts` 导入到一行（395 行）；行为不变，`Sidebar` 6 例与 E2E 全过。
侧栏「回看」收敛为「回看台」单入口（五回看路由都高亮），五回看页顶共用时间镜头条（今日/本周/漫步/地图/统计）互跳、旧路由与深链全保留；E2E 同步并新增 recall-lens 5 例，verify:full 285 过。
