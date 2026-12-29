# M170-01 · 任务卡成本自报台账（E3）

档位：M
成本自报：轮次 4 / 返工 1 / 模型 强
何时读我：调整任务卡成本行、`pnpm metrics` 成本台账或模型分层约定时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) E3。

## 目标

任务卡模板加一行「成本自报：轮次 N / 返工 N / 模型 强|中|便宜」（≤ 1 行）；`close-card` 缺这行时软提示不拦截；`pnpm metrics` 解析各卡成本行，输出成本台账与按卡类型聚合（回答「哪类卡最贵」）；周报输出最贵 3 类卡；AGENTS.md 写入模型分层约定。

## 非目标

不采集 token（无法自动获得）；不做硬拦截（存量卡没有成本行）；类型分类按标题关键词启发式，不求精确。

## 验收标准

- [x] `scripts/cost-ledger-lib.mjs` 单测：成本行解析（合法 / 占位符 / 缺字段）、卡类型分类、最贵 3 类聚合
- [x] 任务卡模板写入「成本自报」行，`AGENTS.md` 写入模型分层约定
- [x] `pnpm metrics` 与 `pnpm metrics --week` 输出成本台账 / 最贵 3 类卡（无成本行时给明确提示）
- [x] `pnpm verify` 全绿

## 涉及文件（预期）

`scripts/cost-ledger-lib.mjs`、`scripts/cost-ledger-lib.test.mjs`、`scripts/metrics-lib.mjs`、`scripts/metrics-lib.test.mjs`、`scripts/metrics.mjs`、`scripts/close-card.mjs`、`docs/tasks/README.md`、`AGENTS.md`

## 规模 / 风险

约 8 文件 / 180 行；风险：正则对全角 / 半角斜杠与空格敏感（单测覆盖）；分类启发式只作趋势参考。

## 实际改动与偏差



- 实测：`node --test scripts/cost-ledger-lib.test.mjs scripts/metrics-lib.test.mjs` 15/15；`pnpm metrics` / `--week` 输出成本台账段（当前 1 张卡已自报、283 张未报）；`pnpm verify` 全绿（9.4s）。
- 偏差：类型分类按标题关键词启发式；存量卡无成本行，仅提示不补录；`close-card` 缺成本行以 `COST_HINT` 软提示不拦截。
- 新增 `scripts/cost-ledger-lib.mjs` 及测试；改 `scripts/metrics*.mjs`、`scripts/close-card.mjs`、任务卡模板、`AGENTS.md`、`docs/tasks/README.md`。
__agent_infra_status=$?
pwd > '/Users/yongxu/Library/Application Support/Doubao/Profile 2/agent_infra/to/lr_62cf433bd318bb7a/non_interactive_cwd_a04f1e8a-8b77-428d-b9be-e01386e72a3d.txt'
exit "$__agent_infra_status"
任务卡成本自报台账：模板成本行、close-card 软提示、metrics 成本台账与最贵 3 类卡
