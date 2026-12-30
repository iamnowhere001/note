# M172-03 · 统计叙事调整：回看首屏、今日签「写 / 看」双面与成长降权

档位：L
成本自报：轮次 3 / 返工 1 / 模型 强
何时读我：调整记录统计首屏叙事、回看分区位置或成长台阶展示时。上游：[产品体验诊断与迭代方案（2026-12）](../../design/product-ux-plan-2026-12.md) C 项、[ADR-0064](../../adr/0064-card-doc-bridge-local-progress-stats.md)。

## 目标

把统计页从「只看写了多少」调成「写与看并重」：今日签增加「看」的一面并在今天没写但有回看时自动翻面；回看面板提到总账之前；连续记录降为一行现状小字，成长台阶默认折叠。

## 非目标

不调整一级导航、不做回看台、不改统计口径与历史数据、不引入图表库或新依赖。

## 验收标准

- [x] 今日签有「写 / 看」两面：`tablist/tab/tabpanel`、数字常显、左右方向键切面并聚焦；今天没写但有回看自动选「看」面
- [x] 「看」面按重遇旧卡 / 回应 / 漫步 / 练习报出今日动作，空态给出「去回顾」入口；「写」面文案弱化连续与台阶，连续徽章改为一行 `.stats-hero-now` 小字
- [x] 回看面板移到今日签之后、总账之前（有笔记时首屏可见）；成长台阶改 `<details>` 默认折叠，点击展开
- [x] 单测 `statsCopy` 7 / `copy` 18 通过；`stats.spec.ts` 5 用例通过；`pnpm ui:audit stats settings` 桌面通过、移动端仅现有命中区提示；`pnpm verify:full` 全绿

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 统计文案函数：写面弱化、看面文案、现状小字 | `design/statsCopy.ts`、`statsCopy.test.ts` | `statsCopy.test.ts` | 无 |
| 2 | 今日签双面签与键盘切换 | `components/stats/StatsHero.tsx`、`styles/stats-look.css` | `stats.spec.ts` | 1 |
| 3 | 回看分区改接 report 并前置，视图聚合今日看面 | `StatsRecallSection.tsx`、`views/StatsView.tsx` | `stats.spec.ts` | 1 |
| 4 | 成长台阶折叠与样式 | `StatsGrowth.tsx`、`styles/stats-look.css` | `stats.spec.ts`、截图 | 1 |
| 5 | 文档与截图证据收口 | 本卡、索引、`CHANGELOG.md` | `pnpm verify`、`pnpm ui:audit` | 1–4 |

## 规模说明

- **为何不拆**：两面今日签、回看前置与成长折叠共用同一份「今日写 / 看」统计聚合，拆开会让首屏叙事分裂；新增样式独立到 `stats-look.css` 避免撑爆 `stats.css` 行数棘轮。
- **回滚顺序**：先把成长台阶恢复为展开的 section，再把回看面板放回主题章；页面数据都由现有 `readRecallEvents` 与 `buildRecallReport` 计算，无数据迁移。
- **每步验证**：文案函数先单测，组件改动跑 `stats.spec.ts` 与 `pnpm screenshot stats settings`，最后跑 `pnpm ui:audit` 与 `pnpm verify:full`。

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/design/statsCopy.test.ts src/design/copy.test.ts` → 25 passed。
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts stats.spec.ts` → 5 passed（含双面签、自动翻面、回看位于总账前、成长默认折叠）。
- 截图：`pnpm screenshot stats settings --out .screenshots/m172` → 6 张；人工检查 `stats-desktop-light.png` / `stats-mobile-light.png` 双面签与回看首屏排版正常。
- 机检：`pnpm ui:audit stats settings` → 桌面两页通过；移动端两页通过（命中区 <44px 为存量提示）。
- 全量：`pnpm verify` → `VERIFY_OK`；`pnpm verify:full` → `VERIFY_FULL_OK`（280 passed / 5 skipped）。

## 实际改动与偏差

实际改动：StatsHero 双面签与键盘切换、statsCopy 写/看文案、StatsView 聚合今日回看并将回看面板前置、StatsGrowth 改 details 折叠；新增 stats-look.css 与 stats E2E 断言。
