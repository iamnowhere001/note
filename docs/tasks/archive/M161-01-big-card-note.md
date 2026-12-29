# M161-01 · 大卡说明（F2）

档位：M
何时读我：改任务卡模板、`close-card` 的大卡校验或 `metrics` 大卡清单时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) F2。

## 目标

不恢复提交规模硬拦截；任务卡模板增「## 规模说明」（为何不拆 / 回滚顺序 / 每步验证）：当卡内声明的预计规模 > 25 文件或 > 1500 行（或已写了规模说明）时必须写全三段，否则 `close-card` 拒绝收尾；`pnpm metrics` 输出实际大卡清单并标出是否带规模说明。

## 非目标

不改提交钩子的规模限制；不回溯修改历史大卡；不自动识别「跨 ≥ 2 模块」（由作者在「规模说明」里自述）。

## 验收标准（可测，每条须能指向证据）

- [x] `close-card-lib.validateBigCardArtifacts` 单测覆盖：小卡放行、声明超阈值缺「规模说明」拒绝、占位或字段不全拒绝、三段齐全放行
- [x] `close-card` 对大卡缺失「规模说明」拒绝（`--force` 记入偏差账本 `bigcard`）
- [x] `pnpm metrics` 输出「大卡清单（> 25 文件或 > 1500 行）」：卡 / 日期 / 有效文件 / 有效行 / 规模说明有无，并在汇总列出大卡数与缺说明数
- [x] `docs/tasks/README.md` 模板与规则、流程文档同步写入大卡说明要求
- [x] `pnpm test:close-card`、`pnpm test:metrics`、`pnpm verify` 全绿

## 涉及文件（预期）

`scripts/close-card-lib.mjs`、`scripts/close-card-lib.test.mjs`、`scripts/close-card.mjs`、`scripts/metrics-lib.mjs`、`scripts/metrics-lib.test.mjs`、`scripts/metrics.mjs`、`docs/tasks/README.md`、`docs/architecture/task-execution-flow.md`

## 规模 / 风险

约 8 文件 / 200 行；风险：规模数字从「规模 / 风险」段正则解析，写法差异可能漏判（已写规模说明的卡一律校验完整性兜底）。

## 实际改动与偏差

完成：close-card-lib 增 parseDeclaredScale / validateBigCardArtifacts / hasBigCardNote；close-card 对声明 >25 文件或 >1500 行缺「规模说明」拒绝（--force 记 bigcard 偏差）；metrics 增「大卡清单」；卡模板 / 流程文档写入。
验证：test:close-card 12 例、test:metrics 13 例、临时大卡实测拒绝、metrics 输出大卡清单、pnpm verify 15 步全绿。
