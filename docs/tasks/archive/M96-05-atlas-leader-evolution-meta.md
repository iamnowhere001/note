# M96-05 · 07 领导者 / 08 演化者 / 09 高观点：板块深读页与收尾

档位：L
何时读我：写或调整 07–09 三个板块的深读数据、补齐 8 板块深读并做 02–09 收尾验证时。上游：[ADR-0056](../../adr/0056-thinking-tools-library.md) 第 9、10 条；[M96-04](M96-04-atlas-learning-money-society.md)。

## 目标

沿用通用板块深读系统，为 07 领导者（10 讲 072–081）、08 演化者（8 讲 082–089）、09 高观点（10 讲 090–099）各写 `atlas/<板块>.ts` 并注册，补齐 02–09 八个板块的深读闭环；随后跑全量质量门（`pnpm verify:full` 或至少 `pnpm verify` + tools E2E）、截图目检与文档收尾，确认八个板块接线 chip 全部显示板块名。

## 视觉目标（参考 + 3 个具体点）

参考：`deep-growth-desktop-light.png` / `deep-decision-mobile-light.png`（M96-03 产物）。具体点：
1. 07–09 沿用同一骨架卡 + 折叠讲次卡 + 接线列表 + 两列自检题版式，不另起样式。
2. 首页 07/08/09 深读子类目默认收起，展开 10 / 8 / 10 行；八个板块的深读子类目齐活且互不挤压。
3. 八个深读页互接 chip 全为中文板块名；深色与 390px 单列不溢出。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 07 领导者深读：四层 10 讲，地基 001/003/004，接线 decision/society/meta | `domain/tools/atlas/leader.ts` | `sectionAtlas.test.ts` | M96-04 |
| 2 | 08 演化者深读：三层 8 讲，地基 002/004/005/006，接线 growth/society/leader | `domain/tools/atlas/evolution.ts` | 同上 | M96-04 |
| 3 | 09 高观点深读：四层 10 讲，地基 001/006，接线 learning/decision/society/leader | `domain/tools/atlas/meta.ts` | 同上 | M96-04 |
| 4 | 注册索引、全量测试/截图/文档收尾、关闭 M96-03..05 | `sectionAtlas.ts`、`sectionAtlas.test.ts`、`e2e/tools.spec.ts`、`scripts/screenshot.mjs`、规格/概览/ROADMAP/任务卡/CHANGELOG | 单测、E2E、`verify` | 1–3 |

## 验收标准（可测）

- [x] 07–09 深读各覆盖该板块全部讲次（10 / 8 / 10），每讲两段读法、容易读偏、怎么用、自检一问齐全，分组不重不漏。
- [x] `SECTION_ATLAS_LIST` 注册全部 02–09 八个板块；`sectionAtlas.test.ts` 断言 8 个板块 id 顺序与各板块讲次数。
- [x] 首页 07/08/09 深读子类目默认收起、展开行数 10 / 8 / 10；`#/learn/deep/{leader,evolution,meta}` 标题、骨架层数、全部讲次芯片与默认 0 展开体正确。
- [x] 三页深链回原文（077 / 084 / 097）无图无尾注；接线区所有板块 chip 显示中文板块名；自检可点开定位。
- [x] 三个深读页浅/深色 axe 无 serious / critical；截图 desktop-light / desktop-dark / mobile-light 目检无溢出。
- [x] 全量 `pnpm verify`（含 guards / docs-facts / budget / check）与 `e2e/tools.spec.ts` 通过；02–09 的 93 讲正文裁剪与目录一致性由 `data.test.ts` 持续守卫。

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/domain/tools/sectionAtlas.test.ts` → 4 passed（8 板块 id 顺序、层数 4/3/4、讲次 10/8/10、地基 ≥2、接线非自身且可解析、自检 ≥4、路由深链与 hash）。
- E2E：`pnpm test:e2e e2e/tools.spec.ts` → 8 passed；新增「板块深读 07–09」断言首页 8 个「· 深读」toggle 默认收起、leader 四层 10 芯片 + `#sa-card-077` 两段读法 + 跳 `#/learn/077` 无图无尾注、evolution 三层 8 芯片 + 084 跳 `#/learn/084`、meta 10 芯片 + 097 跳 `#/learn/097` + 接线 chip「学习教育 · 深读」+ 自检 6 问点开 090；axe 深色段补 `deep/meta/097` 无违规。
- 截图：`pnpm screenshot deep-leader deep-evolution deep-meta --out .screenshots/m96-05` → 9 张；目检 deep-leader desktop-light（四层骨架、077 展开体双栏、自检 6 问两列）、deep-meta desktop-dark（深色对比、接线中文 chip 全显）、deep-evolution mobile-light（390px 单列无溢出）。
- 质量门：`pnpm check`、`pnpm verify:guards`、`pnpm verify:docs-facts`、`pnpm verify` 全绿。
- 数据守卫：`data.test.ts` 持续校验 02–09 共 93 讲只留正文、目录与章节一致。

## 风险

深读解读为编者基于原文的再创作；`atlas/<板块>.ts` 各保持 ≤400 行软限；09 高观点概念抽象，读法需避免空泛，压到具体动作与问句。

## 实际改动与偏差



实际改动：新增 `atlas/{leader,evolution,meta}.ts`（132/112/132 行）并注册进 `SECTION_ATLAS_LIST`，`sectionAtlas.ts` 116 行；`sectionAtlas.test.ts` 扩到 8 个板块并断言层数/讲次；`e2e/tools.spec.ts` 新增 07–09 深读用例并扩 axe；`screenshot.mjs` 深读场景表补 `deep-leader`/`deep-evolution`/`deep-meta`。
偏差：未提交 git；`verify:full` 未跑（跑 `pnpm verify` + `e2e/tools.spec.ts`）；08 演化者按 3 组（生长/运转/转弯）分层，07/09 为 4 层；三页深读文案为编者基于原文的再创作。
新增 atlas/{leader,evolution,meta}.ts（132/112/132 行）注册 8 板块深读，sectionAtlas.ts 116 行；单测扩 8 板块（层数/讲次），E2E 新增 07–09 并扩 axe，截图 9 张目检，verify 全绿
