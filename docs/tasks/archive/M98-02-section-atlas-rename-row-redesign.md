# M98-02 · 思维工具：板块「深读」改称「板块脉络」并重排首页入口行

档位：L
何时读我：改思维工具首页板块面板里「板块脉络」折叠行、板块脉络页标题 / 互接 chip / 引文署名，或把全站用户可见的「深读」改回 / 再改名时。上游：[ADR-0056](../../adr/0056-thinking-tools-library.md) 第 9、15 条；[M96-03](M96-03-section-atlas-growth-decision.md)、[M97-01](M97-01-tools-kb-overview-redesign.md)。

## 目标

用户截图指出首页板块面板里的「深读 演化者 · 深读 … 打开深读 →」一行重复且别扭，要求重排并换词（选定「脉络」）：

1. 首页板块面板里的入口行去掉胶囊标签与重复板块名，改为「⌄ 板块脉络　把各讲接成一张图」；「看脉络 →」常驻行右侧，折叠时也能一步进图；展开后的三列分层不再另挂第二个按钮。
2. 全站用户可见文案把「深读」统一改为「脉络」：页面眉标 `08 演化者 · 脉络`、板块互接 chip `决策判断 · 脉络`、引文署名 `——08 演化者 · 脉络`、`按层深读` → `按层读法`。
3. 地基 / 九讲折叠行、路由 `#/learn/deep/<板块>`、内部标识（`sectionDeep*` / `atlas` / 文件名）与协议、存储、Worker 均不变。

## 非目标

不改板块脉络页内容与数据（除 8 份 `thesisNote` 署名）、不改 `section-atlas.css` 版式、不改截图场景名、不改 ADR 正文与归档卡 / CHANGELOG 历史条目（历史条目保留当时的名字，新增 Unreleased 条目说明改名）；不新增依赖。

## 视觉目标

- **参考图**：现有思维工具首页板块面板的讲次行（点线行）与「地基 / 九讲」折叠行；知识库总览的行内右侧轻量文字入口。
- **抄它 3 个具体点**：① 入口行沿用现有折叠行的字阶（标题 `--text-body` 600、说明 `--text-caption` 次要色）与左侧旋转箭头，不加新容器、不加底色卡片；② 右侧行动是 `.btn-text.btn-sm` 轻量文字链接（`看脉络 →`），与折叠按钮同行、垂直居中，长窄屏换行后仍右对齐；③ 展开后直接接三列分层（沿用 `.fd-chapters` 网格），不再有第二颗重复按钮。
- **版式草图**：虚线分隔 → `⌄ 板块脉络　把各讲接成一张图　　看脉络 →` → 展开三列（层名 + 讲次行）。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 文案键与模板：新增 `sectionDeepRowTitle: '板块脉络'`，`sectionDeepOpen: '看脉络'`、`sectionDeepDesc: '把各讲接成一张图'`、`sectionDeepReadingLabel: '按层读法'`、眉标 / 互接 chip 改「脉络」，去掉不再用的 `sectionDeepTag` | `design/learnCopy.ts`、`design/copy.test.ts` | `vitest run src/design/copy.test.ts` | — |
| 2 | 折叠行重排：`SubcatToggle` 支持可选 `action`（链接 + 回调）并允许省略标签；`DeepSubcategory` 去掉右上重复按钮；`ToolsHome` 传入 `板块脉络` 标题、说明与 `看脉络 →` 链接 | `components/tools/ToolsSubcats.tsx`、`components/tools/ToolsHome.tsx`、`styles/tools.css` | typecheck、vitest、截图 | 1 |
| 3 | 8 份板块数据的引文署名改「脉络」 | `domain/tools/atlas/*.ts` | `vitest run src/domain/tools/sectionAtlas.test.ts` | 1 |
| 4 | E2E 改断言：入口行文案、`看脉络` 为链接且折叠态可直达、互接 chip 显示「· 脉络」 | `e2e/tools.spec.ts` | Playwright `e2e/tools.spec.ts` | 2、3 |
| 5 | 文档回写：规格 / 架构总览改称「板块脉络」，ADR-0056 增补第 15 条，CHANGELOG Unreleased 新增一条 | `docs/spec/Note-产品与技术方案-v3.0.md`、`docs/architecture/overview.md`、`docs/adr/0056-thinking-tools-library.md`、`CHANGELOG.md` | `pnpm verify:docs-facts`、`pnpm verify` | 1 |
| 6 | 截图自评、全量质量门与收尾 | 截图、任务卡、`pnpm close-card` | `pnpm verify`、`pnpm verify:full`、`pnpm close-card` | 4、5 |

## 验收标准（可测）

- [x] 首页板块面板内入口行为「板块脉络　把各讲接成一张图」，同一行不再出现「深读」与重复的板块名；「看脉络 →」是链接且折叠 / 展开都可见，点它直达 `#/learn/deep/<板块>`，点折叠按钮展开三列分层且不再出现第二个「打开…」按钮
- [x] 板块脉络页眉标为 `08 演化者 · 脉络`，互接 chip 为 `决策判断 · 脉络`，引文署名为 `——08 演化者 · 脉络`，按层读法区 `aria-label` 为 `按层读法`
- [x] 地基 / 九讲折叠行样式与交互不回归；`#/learn/deep/<板块>/<讲次>` 深链定位、骨架芯片、自检与回原文不回归；浅 / 深色与 390 窄屏不溢出、axe 无 serious / critical
- [x] `pnpm check`、`pnpm verify`、`pnpm verify:full` 通过，截图（1440 浅 / 深、390 浅）自评通过
- [x] 文档与 CHANGELOG 回写完成，`pnpm close-card M98-02` 归档

## 涉及文件（预期）

`apps/web/src/design/{learnCopy.ts,copy.test.ts}`、`apps/web/src/components/tools/{ToolsSubcats.tsx,ToolsHome.tsx}`、`apps/web/src/styles/tools.css`、`apps/web/src/domain/tools/atlas/*.ts`（8 份仅 `thesisNote`）、`e2e/tools.spec.ts`、`docs/spec/Note-产品与技术方案-v3.0.md`、`docs/architecture/overview.md`、`docs/adr/0056-thinking-tools-library.md`、`CHANGELOG.md`、本卡与 `docs/tasks/README.md`。

## 规模 / 风险

约 20 文件 / 80 行（8 份数据各改 1 行署名，文档仅行内换词保持行号不变）。风险：E2E 选择器从按钮改为链接、折叠行文案不再含板块名，需同步 3 个板块脉络用例与 8 板块齐活循环；`tools.css` 新增样式只走令牌（零散 px 棘轮只许减不许增）；规格文档改写不能增删行（`spec-index.md` 行号守卫）。

## 实际改动与偏差



## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/design/copy.test.ts src/domain/tools/sectionAtlas.test.ts` → 22 passed（`sectionDeepRowTitle` / `看脉络` / `把各讲接成一张图` / `按层读法` / 眉标与互接 chip 均「· 脉络」；8 板块数据覆盖不回归）。
- E2E：`pnpm test:e2e e2e/tools.spec.ts --trace=off` → 8 passed；`pnpm verify:full` → 208 passed / 4 skipped（7.2m）。新增断言：折叠态「板块脉络」行不含板块名且右侧 `看脉络` 链接 `href="#/learn/deep/growth"` 可一步进图；展开后 15 行且 `.tools-subcat button` 为 0；眉标 `02 成长战略 · 脉络` / `08 演化者 · 脉络`、引文署名 `——08 演化者 · 脉络`、`aria-label="按层读法"`；互接 chip `决策判断 · 脉络` / `赚钱逻辑 · 脉络` / `学习教育 · 脉络`；8 板块循环断言各自「看脉络 →」指向对应板块；浅 / 深色 axe 无 serious / critical。
- 质量门：`pnpm check` 0 errors / 0 warnings；`pnpm verify` VERIFY_OK（guards / docs-facts / budget 全绿）；`pnpm verify:full` VERIFY_FULL_OK。
- 截图（自评）：`/tmp/deep-row-shots/row-collapsed-desktop-light.png`、`row-open-desktop-light.png`、`row-open-desktop-dark.png`、`row-open-mobile-light.png`、`deep-evolution-top.png`。浅色折叠态：`› 板块脉络　把各讲接成一张图` 一行读完，右侧 `看脉络 →` 与行垂直居中，无胶囊标签、无重复板块名；展开态：箭头转下，下方直接三列分层（第一层 / 第二层 / 第三层），无第二个按钮；深色：文字与链接对比可读、无重叠；390 窄屏：一行容纳 `板块脉络 / 把各讲接成一张图 / 看脉络 →` 不溢出，三列收为单列；脉络页眉标 `08 演化者 · 脉络` 与引文署名 `——08 演化者 · 脉络` 正常。
- 文档回写：`docs/spec/Note-产品与技术方案-v3.0.md`（行号不变，1100 行）、`docs/architecture/overview.md` 改称「板块脉络」；ADR-0056 增补第 15 条；`pnpm close-card M98-02` 归档并写入 CHANGELOG。
改动：首页板块面板的板块脉络折叠行改为「⌄ 板块脉络　把各讲接成一张图　看脉络 →」（去胶囊标签与重复板块名，链接常驻行右侧，展开区去掉重复按钮）；全站用户可见「深读」改「脉络」（眉标 / 互接 chip / 8 份引文署名 / 按层读法），COPY.sectionDeepTag 移除、新增 COPY.sectionDeepRowTitle，规格 / 架构总览与 ADR-0056 第 15 条回写。
验证：vitest 22 passed、tools E2E 8 passed、pnpm verify VERIFY_OK、pnpm verify:full 208 passed / 4 skipped（7.2m），截图 1440 浅 / 深与 390 浅自评见卡内。
偏差：内部标识（sectionDeep* / atlas / 路由 #/learn/deep）与历史 CHANGELOG / ADR 旧条目 / 归档卡保留「深读」不改。
