# M96-03 · 02–09 只留正文 + 通用板块深读系统 + 02 成长战略 / 03 决策判断深读

档位：L
何时读我：改 02–09 讲次正文裁剪、板块深读路由/组件/样式，或 02/03 两板块深读内容时。上游：[ADR-0056](../../adr/0056-thinking-tools-library.md) 第 9、10 条；[M96-02](M96-02-worldview-foundation.md)。

## 目标

1. **93 讲只留正文**：把 M96-02 的裁剪规则推广到 02–09 全部 93 讲——去导语摘要/外链、正文配图、去「问答与留言 / 读者留言 / 回答与留言」及其后解读尾注；同步重算 `chars / minutes / keywords / profile`，导入脚本内置同一规则。
2. **通用板块深读系统**：沿用「九讲 / 地基」内嵌折叠模式，02–09 每板块一个默认收起的「<板块名> · 深读」子类目 + 独立深读页 `#/learn/deep/<板块>`（`/…/<讲次>` 定位展开）；一页讲清板块骨架、按层读法、踩在哪些地基、和别的板块怎么接、板块自检；可跳回原文。
3. **02 成长战略 / 03 决策判断深读**：四层骨架 + 15 / 16 讲读法，作为通用系统的首批数据。

## 视觉目标（参考 + 3 个具体点）

参考：`deep-growth-desktop-light.png` / `deep-decision-mobile-light.png`；沿用 `diji` 的 `.fd-*` 语言。具体点：
1. 首页子类目行与「地基」一致：折叠行只出现一次「深读 / <板块名> · 深读 / 说明」，展开区列出讲次短名与职能，右上方只保留「打开深读 →」。
2. 深读页：四层骨架卡（层名 + 一句这层解决什么 + 讲次芯片）、折叠讲次卡左两段读法右「容易读偏 / 怎么用」、自检一问与「去读原文」、扁平接线列表与两列自检题。
3. 深色与 390px 单列不溢出；窄屏层名已带「第一层」，隐藏重复的小层号。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 02–09 的 93 讲正文裁剪 + 元数据重算 + 清理无引用配图 + 导入脚本泛化 | 9 个 `public/tools/sections/section-*.json`、`catalog.json`、`scripts/import-tools-wiki.py` | `data.test.ts` | 无 |
| 2 | 深读类型/索引/路由 + 通用页组件 + 子类目拆分 + 样式 + 文案 | `domain/tools/sectionAtlas.ts`、`atlas/{growth,decision}.ts`、`components/tools/{SectionAtlas,ToolsSubcats,ToolsHome,ToolsHomeView}.tsx`、`views/LearnView.tsx`、`design/learnCopy.ts`、`styles/section-atlas.css` | typecheck、vitest | 1 |
| 3 | 测试、截图与文档收尾 | `sectionAtlas.test.ts`、`copy.test.ts`、`e2e/tools.spec.ts`、`scripts/screenshot.mjs`、ADR/规格/概览/ROADMAP/任务卡/CHANGELOG | `verify:guards`、E2E、`verify` | 2 |

## 验收标准（可测）

- [x] 02–09 的 93 讲 Markdown 无 `![`、无「问答与留言 / 读者留言 / 回答与留言」标题、无 `dedao.cn`，正文 4000–8500 字；`catalog.json` 与 8 个 section JSON 的 chars/minutes/keywords/profile 一致，minutes ≤ 22；配图只留 48 张且无孤儿 webp。
- [x] 首页 02–09 每个板块下出现默认收起的「<板块名> · 深读」子类目：02 展开 15 行、03 展开 16 行，行链到 `#/learn/deep/<板块>/<讲次>`；原有九讲与地基子类目不回归。
- [x] `#/learn/deep/growth` 显示标题、4 层骨架、15 讲芯片、默认 0 个展开体；点第一格展开 2 段读法、2 条要点与自检一问；「去读原文」进入 017 且无配图无尾注。
- [x] `#/learn/deep/decision/028` 直链默认展开「非遍历性」；接线区 7 行（4 地基 + 3 板块），点地基 chip 进 `#/learn/diji/006`，点板块 chip 进决策判断深读；自检 6 问点开定位对应讲次。
- [x] 思维工具首页、阅读页、地基页、板块深读与九讲地图 axe 无 serious / critical（浅色与深色）。
- [x] `pnpm check`、`verify:guards`、`verify:budget`、`e2e/tools.spec.ts` 通过；截图 desktop-light / desktop-dark / mobile-light 目检无溢出与重复文案。

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/domain/tools src/design/copy.test.ts` → 文件全过（含 `sectionAtlas.test.ts` 4、`data.test.ts` 7、`copy.test.ts` 18）。
- 形状与预算：`pnpm verify:guards`、`pnpm verify:budget`、`pnpm verify:docs-facts` 通过（结果见收尾命令输出）。
- E2E：`pnpm test:e2e e2e/tools.spec.ts` → 6 passed（含板块深读 1 例、038 只留正文断言、浅/深色 axe）。
- 截图：`pnpm screenshot learn deep-growth deep-decision --out .screenshots/m96-03` → 9 张；目检：骨架四层与芯片、折叠卡左右分栏、接线与自检两列正常，深色与 390px 无溢出、无重复层号。
- 质量门：`pnpm verify` 通过。

## 风险

深读解读是编者（AI）基于各讲原文的再创作，不是课程原文；`#/learn/deep/<板块>/<讲次>` 依赖 `parseSectionAtlasRoute` 对板块 id 与讲次 id 的双重校验（非法讲次回落全部收起）；深读子类目折叠状态仅会话内，不存本机；接线区对尚未注册深读的板块回落显示板块 id（随 M96-04/05 补齐）。

## 实际改动与偏差



实际改动：裁剪 02–09 的 93 讲并重算目录元数据（保留 48 张被卷首/尾声/附录/延伸阅读引用的图）；新增 sectionAtlas 索引/路由、atlas/{growth,decision}.ts、SectionAtlas 组件、section-atlas.css，ToolsSubcats 拆出深读行，LearnView 在讲次前匹配深读路由。
验收：tools E2E 6 passed；截图 9 张已目检；verify 结果见卡尾。
偏差：未提交 git；verify:full 未跑（仅跑 tools.spec.ts 与本卡相关单测）。
实际改动：裁剪 02–09 的 93 讲并重算元数据（保留 48 张引用图）；新增 sectionAtlas 索引/路由、atlas/growth+decision、SectionAtlas 组件与样式，ToolsSubcats 拆出深读行，LearnView 先匹配深读路由。验收：tools E2E 6 passed，截图 9 张目检，pnpm verify 全绿。偏差：未提交 git；verify:full 未跑。
