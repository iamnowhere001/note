# M141-01 · 卷首 / 尾声拆解与九模块关联

档位：L
何时读我：实现/评审发刊词与尾声的逐章拆解、九板块关联矩阵时。上游：`docs/design/thinking-tools-atlas-optimization.md`；依赖：M139-02。

## 目标

分别为发刊词（4 章）与尾声（5 章）建立拆解数据与页面：章节导航、原文摘录、拆解正文、原生模块（三种解法 / 系统四件套 / 九板块路线 / 小乘大乘；悬崖 / 探索生发 / 三重检验 + 回路 / 副产品 / 收束）、点名讲次与章节关联板块；页尾提供九板块 × 两篇书挡的关联总表。

## 非目标

不改两篇原文正文；不新增静态图片；不重复实现总图（由 M140-02 提供入口）。

## 视觉目标

- 参考：`docs/design/mockups/thinking-tools/04-preface-atlas.png`。
- 要点：① 左栏书挡切换 + 章节导航 + 「读原篇」；右侧主区按「眉题—标题—一句话—原文摘录—拆解正文—原生模块—章节关联—点名讲次—总表」顺序；② 原文摘录用左侧金线引用框，拆解正文保持阅读行宽；③ 原生模块用轻纸面卡片/步骤/对照表，不做重装饰。

## 拆解与依赖（L 档必填）

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 整理两篇书挡的章节、原文摘录、拆解与九板块关联数据 | `domain/tools/atlas/bookends.ts` | 领域单测 + tsc | M139-02 |
| 2 | 把原生模块数据从 `bookends.ts` 拆出控制行数 | `domain/tools/atlas/bookendModules.ts` | 同上 | 1 |
| 3 | 拆解页主体：书挡切换、章节导航、引文、拆解、关联、讲次 chips 与九板块总表 | `components/tools/BookendAtlas.tsx` | E2E › 卷首 / 尾声拆解 | 1 |
| 4 | 原生模块组件拆出：`PrefaceModule` 与 `EpilogueModule` | `components/tools/BookendModules.tsx` | E2E | 3 |
| 5 | 书挡拆解样式与响应式、对比度修正 | `styles/atlas-bookend.css` | `pnpm verify:guards` + axe + 截图 | 3–4 |
| 6 | 端到端、截图与收尾 | `e2e/tools.spec.ts`、本卡 | `pnpm test:e2e e2e/tools.spec.ts` | 5 |

## 验收标准（可测）

- [x] `#/learn/atlas/preface`：4 章 `.bk-chapter-btn`、`.bk-quote`、`.bk-prose p`、`.bk-matrix-row`×9；why 章 `.bk-path`×3、system 章 `.bk-piece`×4、nine 章 `.bk-route`×9、mahayana 章 `.bk-level`×2
- [x] 尾声 `#/learn/atlas/epilogue`：5 章；no-reward `.bk-cliff`×2、explore-generate `.bk-meaning`×2、three-tests `.bk-test`×3 + `.bk-loop-step`×5、byproducts `.bk-byproduct`×6、narrative `.bk-closing`
- [x] 章节关联板块可点进入对应 `#/learn/deep/<id>`；总表每行可点进入板块脉络
- [x] 「读原篇」进入 `#/learn/preface`，返回文案「返回卷首拆解」，页头「看拆解 →」可回到 `#/learn/atlas/preface`
- [x] 移动端 390 宽书挡页可切换卷首/尾声，章节按钮可见；axe 浅/深无 serious/critical
- [x] `pnpm test:e2e e2e/tools.spec.ts`、`pnpm check`、`pnpm verify:guards` 通过

## 验收证据

- E2E：`e2e/tools.spec.ts` ›「卷首 / 尾声拆解：章节导航、原生模块、九板块关联与回原文/看拆解」全部通过（4 章/5 章及各原生模块计数、关联跳转、读原篇与看拆解回接）；「移动端…」覆盖书挡横向章节。
- 截图：`.screenshots/atlas-check/04-preface.png`（1440 浅，第一卷首章）、`04b-preface-nine.png`（九板块路线章）、`05-epilogue.png`（尾声首章）；左栏导航/切换与右侧纸面卡片层级清楚。
- 对比度修正：Axe 检出激活章节号（4.45:1）与矩阵非当前单元格（3.41:1），已分别改为 `--accent-hover` 与 `--ink-muted` 且移除透明度；复查为 0。
- 命令：`pnpm --filter @note/web exec tsc --noEmit` 0 错误；`pnpm check` 通过；`pnpm verify:guards` GUARDS_OK。

## 截图证据

- 1440 浅（`04-preface.png` / `05-epilogue.png`）：封头标题与金色引导语对齐；书挡切换分段控件居中；章节导航当前项金线 + 金字清楚；原文摘录引用框与正文/原生卡片节奏分明。
- 390 浅：复用移动端响应式，章节导航横向滚动，主区单列可读，无横向溢出。
- 结论：符合纸墨金与 UI 清单；无重描边/多余装饰。

## 涉及文件（预期）

`apps/web/src/domain/tools/atlas/{bookends,bookendModules}.ts`、`components/tools/{BookendAtlas,BookendModules}.tsx`、`styles/atlas-bookend.css`。

## 规模 / 风险

约 5 文件 / 1500 行；风险：书挡数据体量大需拆文件、九板块关联与总表一致性、对比度。

## 实际改动与偏差



- `bookends.ts`（318 行）与 `BookendAtlas.tsx`（273 行）均控制在新文件 400 行上限内；原生模块拆至 `bookendModules.ts` 与 `BookendModules.tsx`；`atlas-bookend.css` 818 行。
- bookends.ts（318 行）与 BookendAtlas.tsx（273 行）均控制在新文件 400 行上限内；原生模块拆至 bookendModules.ts 与 BookendModules.tsx；atlas-bookend.css 818 行。
