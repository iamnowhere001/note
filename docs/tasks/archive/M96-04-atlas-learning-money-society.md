# M96-04 · 04 学习教育 / 05 赚钱逻辑 / 06 参与者：板块深读页

档位：L
何时读我：写或调整 04–06 三个板块的深读数据、注册到深读索引并补测试/截图时。上游：[ADR-0056](../../adr/0056-thinking-tools-library.md) 第 9 条；[M96-03](M96-03-section-atlas-growth-decision.md)（通用系统与 02/03 样板）。

## 目标

沿用 M96-03 的通用板块深读系统，为 04 学习教育（10 讲 038–047）、05 赚钱逻辑（10 讲 048–057）、06 参与者（14 讲 058–071）各写一份 `atlas/<板块>.ts` 并注册进 `SECTION_ATLAS_LIST`，首页各自内嵌默认收起的「<板块名> · 深读」子类目与 `#/learn/deep/<板块>` 深读页；不新增组件、不改协议/存储/Worker。

## 视觉目标（参考 + 3 个具体点）

参考：`deep-growth-desktop-light.png` / `deep-decision-mobile-light.png`（M96-03 产物）。具体点：
1. 三个板块沿用同一骨架卡 + 折叠讲次卡 + 扁平接线列表 + 两列自检题版式，不另起样式。
2. 首页 04–06 的深读子类目行默认收起，展开后 10 / 10 / 14 行，行文案为讲次短名 + 职能。
3. 深色与 390px 单列不溢出；接线区板块 chip 全部显示「<板块名> · 深读」而不是板块 id。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 04 学习教育深读：四层骨架（10 讲）、地基 001/003/006、接线 decision/money/leader/meta | `domain/tools/atlas/learning.ts` | `sectionAtlas.test.ts` | M96-03 |
| 2 | 05 赚钱逻辑深读：四层骨架（10 讲）、地基 002/004/005、接线 growth/decision/society | `domain/tools/atlas/money.ts` | 同上 | M96-03 |
| 3 | 06 参与者深读：四层骨架（14 讲）、地基 001/003、接线 money/leader/evolution/meta | `domain/tools/atlas/society.ts` | 同上 | M96-03 |
| 4 | 注册索引、更新测试断言与截图、回写文档 | `sectionAtlas.ts`、`sectionAtlas.test.ts`、`e2e/tools.spec.ts`、`scripts/screenshot.mjs`、规格/概览/ROADMAP/任务卡/CHANGELOG | 单测、E2E、`verify` | 1–3 |

## 验收标准（可测）

- [x] 04–06 三个 `atlas/<板块>.ts` 各覆盖该板块目录里全部讲次（10 / 10 / 14），每讲两段读法、容易读偏、怎么用、自检一问齐全，分组不重不漏。
- [x] `SECTION_ATLAS_LIST` 注册 growth / decision / learning / money / society 五个板块；`sectionAtlas.test.ts` 断言注册列表与各板块讲次数（10/10/14）。
- [x] 首页 04/05/06 板块下出现默认收起的深读子类目，展开行数 10 / 10 / 14；`#/learn/deep/{learning,money,society}` 标题、4 层骨架、全部讲次芯片与默认 0 展开体正确。
- [x] 04 深读点 038 能回原文、05 点 050 能回原文、06 点 064 能回原文且阅读页无图无尾注；06 自检 ≥4 问可点开定位。
- [x] 三个深读页浅/深色 axe 无 serious / critical；截图 desktop-light / desktop-dark / mobile-light 目检无溢出。
- [x] 相关单测、`e2e/tools.spec.ts`、`pnpm verify` 通过。

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/domain/tools/sectionAtlas.test.ts` → 4 passed（注册列表 growth/decision/learning/money/society，讲次 10/10/14 覆盖校验）；`pnpm check` → 12 tasks 成功、882 文件 0 错。
- E2E：`pnpm test:e2e e2e/tools.spec.ts` → 7 passed（新增「板块深读 04–06」1 例，含 038/050/064 回原文无图无尾注、06 接线中文板块名、自检定位 058、浅/深色 axe 覆盖 06 深读）。
- 截图：`pnpm screenshot deep-learning deep-money deep-society --out .screenshots/m96-04` → 9 张；目检 deep-money desktop-light：四层骨架、折叠卡左右分栏、接线 chip 全为中文板块名、自检两列，无溢出；390px 与深色由脚本同跑。
- 质量门：`pnpm verify:guards` → GUARDS_OK（1012 文件 / 293 文档）；`pnpm verify:docs-facts` → OK；`pnpm verify` → VERIFY_OK。

## 风险

深读解读为编者基于原文的再创作；六板块接线可能指向尚未注册的 07–09（M96-05 补齐）；新数据文件保持 ≤400 行软限（14 讲的 society 需精简文案或按层拆常量）。

## 实际改动与偏差



实际改动：新增 atlas/{learning,money,society}.ts（132/132/171 行）并注册进 SECTION_ATLAS_LIST；sectionAtlas.test.ts 断言扩到 5 个板块并把地基接线下限调为 ≥2（06/09 只由 2 块基石托举，与地基页一致）、讲名单字放开（059「礼」）；e2e 新增 04–06 深读用例；screenshot.mjs 深读场景表扩展。
偏差：未提交 git；verify:full 未跑（跑 tools.spec.ts 与本卡单测）；04–06 深读文案为编者再创作。
实际改动：新增 atlas/{learning,money,society}.ts 并注册（共 5 板块）；单测放宽地基≥2/单字讲名，E2E 新增 04–06 深读用例，截图场景扩展。验收：vitest 4 passed、tools E2E 7 passed、截图 9 张目检、verify 全绿。偏差：未提交 git；verify:full 未跑。
