# M94-01 · UI 交付闭环：自检清单、任务卡视觉字段与样式棘轮守卫

档位：M
何时读我：实现或调整 UI 交付流程、样式守卫与任务卡模板时。上游：[design-system.md](../../design/design-system.md)、[visual-system.md](../../design/visual-system.md)；参考：[agent-governance-review.md](../../architecture/agent-governance-review.md)「视觉卡验收靠目检」条目。

## 目标
把「反复改还是毛坯」的三处缺口补成可执行流程：视觉目标前置（参考图 + 3 个具体点）、交付前截图自评（`pnpm screenshot` + 10 条毛坯自检）、组件样式漂移由守卫棘轮拦住（零散 px / `!important` / 手写裸 `<select>` / 无类名裸控件）。

## 非目标
不改业务代码与界面观感；不改令牌值、预算阈值与视觉快照基线；不新增 runtime 依赖；不搭完整 UI 验收平台（搁置的 M24-01 不动）。

## 验收标准（可测）
- [x] `docs/design/ui-checklist.md` 存在并在 `docs/README.md` 登记（无孤儿文档），含开工视觉目标、六维打磨顺序、交付前截图自评 10 条、版式配方、守卫速查
- [x] `docs/tasks/README.md` 任务卡模板新增「视觉目标（UI 卡必填）」「截图证据（UI 卡必填）」两个字段，新卡复制即可用
- [x] `scripts/verify/style-budget-lib.mjs` 纯函数 + `node --test` 单测：零散 px（0/1/2px 豁免、注释不计）、`!important`、裸控件（无 className 的 button/select，含多行箭头函数不误报）、原生 select 计数、棘轮只增即报
- [x] `pnpm verify:guards` 接入 `RAW_PX` / `IMPORTANT` / `RAW_SELECT` / `BARE_CONTROL`，基线在 `scripts/verify/style-budget-allow.json`（现有代码全过；人为新增零散 px / `!important` / 裸 select / 无类名 button 时报错）
- [x] `pnpm check` 与 `pnpm verify` 全绿

## 验收证据
- 单测：`node --test scripts/verify/style-budget-lib.test.mjs` → 7 通过；`pnpm test:verify` → 12 通过（预算 5 + 样式 7）。
- 守卫：`pnpm verify:guards` → `GUARDS_OK`（37 个样式文件 px 基线共 3481、`!important` 4、手写 select 2）；探针（临时追加 `.probe { padding: 13px; color: red !important; }` 与含裸 `<select>` / `<button>` 的临时 tsx）→ 四条 `RAW_PX` / `IMPORTANT` / `RAW_SELECT` / `BARE_CONTROL` 全部命中，恢复后重跑 `GUARDS_OK`。
- 质量门：`pnpm check` 0 errors；`pnpm verify` → `VERIFY_OK`（6.6s）；`pnpm verify:docs-facts` → `DOCS_FACTS_OK`（活区 3 张卡）。

## 涉及文件（预期）
`docs/design/ui-checklist.md`、`docs/README.md`、`docs/tasks/README.md`、`docs/design/design-system.md`、`docs/product/invariants.md`、`docs/commands.md`、`AGENTS.md`、`scripts/verify/{style-budget-lib.mjs,style-budget-lib.test.mjs,style-budget-allow.json,guards.mjs}`、`package.json`

## 规模 / 风险
约 11 文件 / 300–400 行。风险：px 棘轮对存量 CSS 是「只许减」基线，合法新增须同时把同文件一处 px 换成令牌（或在任务卡写明后经批准调基线）；原生 `<select>` 现有 2 处（`DocMoveDialog.tsx`）进基线不强制迁移。

## 实际改动与偏差

新增 UI 交付自检清单（开工视觉目标 / 六维打磨顺序 / 截图自评 10 条 / 版式配方），登记文档索引、AGENTS 红线、设计系统与体验不变量；任务卡模板新增视觉目标与截图证据字段。
样式守卫新增 RAW_PX / IMPORTANT / RAW_SELECT / BARE_CONTROL 棘轮：style-budget-lib 纯函数 + 单测 + style-budget-allow.json 基线，verify:guards 接入。
偏差：DocMoveDialog.tsx 现有 2 处手写 select 进基线不强制迁移；流程改动无用户可感知变化，未写 CHANGELOG。
