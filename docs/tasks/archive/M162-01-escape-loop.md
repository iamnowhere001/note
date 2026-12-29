# M162-01 · 逃逸闭环（Q3）

档位：M
何时读我：改 `fix` 提交守卫、`metrics` 逃逸清单或任务卡模板逃逸段时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) Q3。

## 目标

`fix` 提交必须带回归测试改动（`*.test.*` / `*.spec.*` / `e2e`），或在提交信息写明 `无需回归: <原因>`，否则 commit-msg 钩子拦截；`pnpm metrics` 增「逃逸清单」列出 7 天内被 fix 引用卡号及其 fix 是否带回归测试；任务卡模板加「逃逸闭环」一行。

## 非目标

不自动判定「逃逸是否修复」；不改 `escaped` 的统计口径；不回溯补写历史逃逸。

## 验收标准（可测，每条须能指向证据）

- [x] 钩子单测：无测试改动的 `fix` 被拦截；带 `*.test.ts` / `*.spec.ts` 放行；带 `无需回归: 原因` 放行（`pnpm test:hooks`）
- [x] `metrics-lib.buildEscapeList` 单测：只列 7 天内引用卡号的 fix，并标出回归测试「有 / 缺」
- [x] `pnpm metrics` 输出「逃逸清单（7 天内 fix 引用卡号）」段
- [x] 任务卡模板、`docs/tasks/README.md`、`docs/architecture/task-execution-flow.md`、`CONTRIBUTING.md`、`AGENTS.md` 写入逃逸闭环规则
- [x] `pnpm test:hooks`、`pnpm test:metrics`、`pnpm verify` 全绿

## 涉及文件（预期）

`scripts/git-hooks-lib.mjs`、`scripts/git-hooks-lib.test.mjs`、`scripts/metrics-lib.mjs`、`scripts/metrics-lib.test.mjs`、`scripts/metrics.mjs`、`docs/tasks/README.md`、`docs/architecture/task-execution-flow.md`、`CONTRIBUTING.md`、`AGENTS.md`

## 规模 / 风险

约 9 文件 / 180 行；风险：既有 fix 提交风格需补 `无需回归:` 说明或测试改动，钩子才放行（提示明确）。

## 实际改动与偏差

完成：钩子对 fix 提交要求带回归测试改动或写明「无需回归: 原因」（含 [S]）；metrics 新增 buildEscapeList 与「逃逸清单（7 天内 fix 引用卡号）」段；卡模板加「逃逸闭环」段；README / 流程文档 / CONTRIBUTING / AGENTS / commands 同步。
验证：git-hooks 16 例、metrics 10 例全过；pnpm metrics 输出逃逸清单 8 条（7 有 1 缺）；pnpm verify 全绿。
