# M159-01 · 偏差账本与周报（G3 + F4 + F1 度量侧）

档位：M
何时读我：改 `scripts/close-card*` 的偏差记账 / 清零、或 `scripts/metrics*` 的度量与周报时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) G3 / F4 / F1。

## 目标

`close-card --force` 的未勾验收 / 缺 L 产物自动记入本地 `.metrics/deviations.json`，未清零条目 ≥ 2 时下一张卡 `close-card` 拒绝收尾（先清零或转已知缺口卡）；`pnpm metrics` 增「偏差账本」与「S 快线段」；`pnpm metrics --week` 生成最近 7 天摘要到 `.metrics/week.md`。

## 非目标

不改历史卡片的验收状态；不把 `.metrics/` 纳入版本库；不做自动清零（清零必须带说明）。

## 验收标准（可测，每条须能指向证据）

- [x] `deviation-ledger-lib` 单测覆盖：记账去重、清零带备注、未清零 ≥ 2 触发阻塞（`node --test scripts/deviation-ledger-lib.test.mjs`）
- [x] `close-card --clear-deviation <卡ID> --note "…"` 可清零并写回账本；缺 `--note` 拒绝
- [x] `close-card --force` 收尾时自动记入偏差账本；未清零 ≥ 2 时拒绝下一张卡收尾并列出待清零项
- [x] `pnpm metrics` 输出「偏差账本」（force / 未勾项 / 未清零清单）与「S 快线段」（超 3 文件或 100 行的 S 提交提示补卡）
- [x] `pnpm metrics --week` 输出 `.metrics/week.md`：近 7 天提交 / 卡 / S 档 / 返工 fix / 大提交 / 无卡提交 / 文档预算 + 三问模板
- [x] `pnpm test:metrics`、`pnpm test:close-card`、`pnpm verify` 全绿

## 涉及文件（预期）

`scripts/deviation-ledger-lib.mjs`（新）、`scripts/deviation-ledger-lib.test.mjs`（新）、`scripts/close-card.mjs`、`scripts/metrics-lib.mjs`、`scripts/metrics-lib.test.mjs`、`scripts/metrics.mjs`、`package.json`、`docs/commands.md`、`docs/architecture/task-execution-flow.md`

## 规模 / 风险

约 9 文件 / 350 行；风险：`close-card` 阻塞规则对连续 `--force` 生效（有明确清零出口）；账本为本地文件，换机不继承。

## 实际改动与偏差

完成：deviation-ledger-lib + close-card 自动记账 / --clear-deviation / 未清零 ≥ 2 阻塞收尾；metrics 增 S 快线段、偏差账本与 --week 周报（.metrics/week.md）。
验证：test:metrics 12 例、test:close-card 11 例、临时账本实测阻塞与清零、pnpm metrics / --week 实测、pnpm verify 15 步全绿。
