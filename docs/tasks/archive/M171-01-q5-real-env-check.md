# M171-01 · Q5 真实环境验账第一份记录

档位：M
成本自报：轮次 2 / 返工 0 / 模型 强
何时读我：按季度核对真实环境验账进度时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) Q5、[M5 报告](../../reports/M5.md)。

## 目标

按治理方案 Q5 建立季度验账记录：把可在本机真实复现的项先跑出带日期证据（`verify:full --bench`），不可复现项（真实 R2 恢复、Windows/macOS 真机矩阵、7 天国内网络）明确标为待用户环境，写入 `docs/reports/2026-12-29-q5-check.md` 并从 `docs/README.md` 可达。

## 非目标

不伪造真实账号 / 真机 / 网络记录；不改任何运行时或产品功能。

## 验收标准

- [x] 记录包含 `verify:full --bench` 本次真实结果与基准数字（日期、head、通过数、耗时）
- [x] 四项验账逐条标状态：已验 / 待用户环境 + 具体阻塞条件
- [x] 报告从 `docs/README.md` 链接可达，`pnpm verify` 全绿

## 涉及文件（预期）

`docs/reports/2026-12-29-q5-check.md`、`docs/README.md`、`docs/tasks/README.md`

## 规模 / 风险

3 文件 / 约 50 行；风险：报告只反映本次本机环境，不代表真实账号与真机。

## 实际改动与偏差



- 实测：`pnpm verify:full --bench` → `VERIFY_FULL_OK`（230.5s，279 passed / 5 skipped / 5 bench passed，head `72ada8c`）；`pnpm verify` 全绿（15.8s）。
- 偏差：本机无头 shell 在无显示状态下渲染停滞，临时用完整 Chromium 通道跑 E2E，`e2e/playwright.config.ts` 已还原未提交；R2 恢复 / Windows 真机 / 7 天网络 / 跨浏览器仍待用户环境。
- 仅文档：新增 Q5 报告、`docs/README.md` 与任务卡索引各一行，无代码改动。
__agent_infra_status=$?
pwd > '/Users/yongxu/Library/Application Support/Doubao/Profile 2/agent_infra/to/lr_6eaebdc7d7f731bc/non_interactive_cwd_e33a9b85-ec6e-434f-91c8-dff9b141289f.txt'
exit "$__agent_infra_status"
Q5 真实环境验账第一份记录：本机 verify:full --bench 实测与待用户环境清单
