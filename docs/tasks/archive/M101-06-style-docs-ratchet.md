# M101-06 · 样式与文档棘轮守卫：CSS 单文件上限 + 活文档总量预算

档位：M
何时读我：改 `scripts/verify/{guards,style-budget-lib,docs-facts-lib,style-budget-allow.json}` 或新增大型样式 / 活文档时。上游：`docs/design/ui-checklist.md`、`docs/commands.md`。

## 目标
1. 样式单文件行数上限 900（`tokens.css` 豁免）：超过 900 行的存量文件登记进 `scripts/verify/style-budget-allow.json` 的 `styleLines` 基线，基线只许降不许涨；新文件超过 900 行直接失败（`STYLE_SIZE`）。
2. 活文档总量预算：`docs-facts-lib.mjs` 新增 `LIVE_DOC_LIMITS`（行数 5600 / 文件数 30，不含 `docs/tasks/`、`docs/adr/`、归档），由 `checkLiveDocBudget` 在 `verify:docs-facts` 里检查；超出时提示先合并 / 删减，上调需在任务卡写明。
3. 纯函数补单测（`style-budget-lib.test.mjs`、`docs-facts-lib.test.mjs`）：边界值、基线只许降、新文件超限、活文档排除任务卡 / ADR。
4. 不改任何严格性（只新增守卫，不放松既有守卫阈值）；同步 `docs/commands.md` 与守卫输出说明。

## 非目标
不拆 `learn.css` / `views.css` 等存量超大样式文件（只冻结增长，拆分另开卡）；不看 `docs/tasks/archive` 与 `docs/adr` 体量；不改现有限额 `DOC_LIMITS`。

## 验收标准（可测）
- [x] 红：新增单测在实现前失败（缺 `countCssLines` / `checkStyleLines` / `LIVE_DOC_LIMITS` / `checkLiveDocBudget`）——`pnpm test:verify` 与 `pnpm test:docs-facts` 均失败
- [x] 绿：`pnpm test:verify` 14 pass、`pnpm test:docs-facts` 6 pass；`pnpm check` 通过（12 tasks，0 warnings）
- [x] `pnpm verify` → `VERIFY_OK（6.1s）`（`verify:guards` 输出含「单文件 ≤ 900 行或基线内」；`verify:docs-facts` 输出含「活文档总量预算」）
- [x] 负向自检：`learn.css` 追加 2 行 → `STYLE_SIZE: apps/web/src/styles/learn.css — 1734 行 > 基线 1732 行`；临时新增 200 行活文档 → `活文档 5666 行 > 5600 行预算`；均已还原

## 涉及文件（预期）
改 `scripts/verify/{style-budget-lib.mjs,style-budget-lib.test.mjs,docs-facts-lib.mjs,docs-facts-lib.test.mjs,docs-facts.mjs,guards.mjs,style-budget-allow.json}`、`docs/commands.md`、`docs/design/ui-checklist.md`

## 规模 / 风险
约 8 文件 / 约 180 行。风险：低——只新增守卫与纯函数；`styleLines` 基线按当前实测写入，先在仓库实跑 `pnpm verify` 确认不误伤。
## 实际改动与偏差



- `checkStyleLines(lineCounts, allowLines, maxLines = 900)` 内豁免 `tokens.css`（纯函数自包含），`guards.mjs` 跳过该文件统计后传入全量行数；基线 `styleLines` 收录 10 个存量超 900 行文件（learn 1732 / views 1533 / stats 1368 / tools 1088 / sidebar 1067 / map 1041 / walk 1026 / docs/editor-blocks 970 / settings/shortcuts 962 / docs/doc-page 927）。
- 活文档预算实测 28 个 / 5466 行，上限设 5600 行 / 30 个（约 2 个文档、134 行余量），统计口径与 `docs-facts.mjs` 的 `walk` 一致（跳过 archive 目录），排除 `docs/tasks/`、`docs/adr/`、`docs/archive/`。
- 未改任何既有守卫阈值（`rawPx` / `important` / `rawSelect` / `DOC_LIMITS` 原样），仅新增两条守卫；`style-budget-allow.json` 只追加 `styleLines` 字段并更新 `_note`。
新增样式单文件 900 行上限（存量 styleLines 棘轮）与活文档总量预算（5600 行 / 30 个），补纯函数单测与负向自检
