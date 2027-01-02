# M190-01 · 对照 agent-iteration.md 的审视优化：证据门硬熔断、清理成本自报死规则、ADR 复审基线

档位：L
何时读我：实现/评审本卡时。上游：[`docs/architecture/agent-iteration.md`](../../architecture/agent-iteration.md) §4.2–§5.3；依赖：M189-01、M158-01、M165-01。

## 目标
把 `agent-iteration.md` 审视出的三处偏差落地：1) 证据门由软提示升硬门（A2 已批准）并加已知失败白名单；2) 移除已判死的「成本自报」规则与台账；3) 为缺复审日期的采纳 ADR 补复审基线。

## 非目标
不改业务协议 / schema / 状态机；不改 `scripts/verify/*` 阈值；不引入新依赖；不批量改写 ADR 正文。

## 规模说明（大卡必填）
- 为何不拆：三项都是「让流程与 agent-iteration.md 对齐」的流程清理，共用同一套脚本单测与守卫验证；拆开会重复跑 verify。
- 回滚顺序：先撤 ADR 头（纯文本），再恢复成本自报（revert 脚本改动），最后恢复证据门软校验。
- 每步验证：每项独立跑对应单测（`pnpm test:close-card` / `pnpm test:metrics`），收尾跑 `pnpm verify`。

## 拆解与依赖（L 档必填）
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 证据门硬熔断 + 已知失败白名单 | `scripts/close-card*.mjs`、`scripts/close-card-lib.test.mjs`、`e2e/known-fails.json`、文档 | `pnpm test:close-card` | — |
| 2 | 清理成本自报死规则 | `AGENTS.md`、`docs/tasks/README.md`、`scripts/close-card.mjs`、`scripts/metrics*.mjs`、`scripts/cost-ledger-lib*` | `pnpm test:metrics` | — |
| 3 | ADR 复审基线补齐 | `docs/adr/*.md`（62 篇采纳） | `pnpm adr:review` | — |
| 4 | 文档同步与验证 | `AGENTS.md`、`docs/commands.md`、`docs/architecture/task-execution-flow.md`、`docs/architecture/agent-iteration.md` | `pnpm verify:guards` + `pnpm check` | 1–3 |

## 验收标准（可测，每条须能指向证据）
- [x] M/L 卡收尾时 `.metrics/gate.json` 缺失 / 过期 / 未过会拒绝，`--force` 记偏差；白名单外失败不得 `--force`
- [x] `e2e/known-fails.json` 存在，白名单命中（未过期）时放行并打印说明
- [x] 成本自报相关要求 / 台账 / 脚本从 AGENTS.md、任务卡模板、close-card、metrics 移除，无残留引用
- [x] 62 篇采纳 ADR 头部有 `复审：2027-04`，`pnpm adr:review` 的「缺复审日期」为 0
- [x] `pnpm verify:guards`、`pnpm test:close-card`、`pnpm test:metrics` 通过

## 验收证据（L 档必填）
- 证据门硬校验：`scripts/close-card-lib.test.mjs` 用例「evaluateGate 对 M/L 卡做证据门硬校验：缺失 / 过期 / 未过都拦截，白名单命中才放行」（覆盖白名单命中 / 过期 / 非 E2E 失败不可豁免）；`pnpm test:close-card` 12/12 通过；`e2e/known-fails.json` 已创建（空名单）。
- 成本自报移除：`scripts/metrics-lib.test.mjs` 用例「renderMarkdown 与周报不再输出成本自报台账（P1 已判死）」；`scripts/cost-ledger-lib.mjs` 与测试已删除；`pnpm test:metrics` 15/15 通过；`grep 成本自报` 仅剩判死说明与历史卡。
- ADR 复审基线：62 篇采纳 ADR 插入 `复审：2027-04`（跳过 2 篇废弃）；`pnpm adr:review` 输出「需处理 0 张」（改前 62 张）。
- 守卫与全量：`pnpm verify:guards` GUARDS_OK；`pnpm check` 14 tasks success + oxlint 0 errors；`pnpm verify:docs-facts` DOCS_FACTS_OK；`pnpm docs:budget` 5819/7200（81%）。

## 涉及文件（预期）
`scripts/close-card.mjs`、`scripts/close-card-lib.mjs`、`scripts/close-card-lib.test.mjs`、`scripts/metrics.mjs`、`scripts/metrics-lib.mjs`、`scripts/metrics-lib.test.mjs`、`scripts/cost-ledger-lib.mjs`（删）、`scripts/cost-ledger-lib.test.mjs`（删）、`scripts/verify-scope-lib.mjs`、`e2e/known-fails.json`（新）、`AGENTS.md`、`docs/tasks/README.md`、`docs/commands.md`、`docs/architecture/task-execution-flow.md`、`docs/architecture/agent-iteration.md`、`docs/adr/*.md`

## 规模 / 风险
约 75 文件 / 120 行；风险：ADR 批量插入需避免破坏头部解析与链接。

## 实际改动与偏差


完成：证据门升硬门 + `e2e/known-fails.json` 白名单（A2 已批准）；移除成本自报死规则与脚本；62 篇采纳 ADR 补复审基线；文档同步（AGENTS / commands / 流程 / agent-iteration / governance-2027）。
偏差：无。未提交，等待用户确认提交方式（A2 提交信息需带 `A2-approved:`）。

## 逃逸闭环
（合入后 7 天内若有 `fix` 提交引用本卡，补一行：现象 → 缺的验收 → 新增守卫 / 用例；没有就删掉本节）
完成：证据门硬门 + 已知失败白名单（A2 批准）、移除成本自报死规则、62 篇采纳 ADR 补复审基线；守卫 / 单测 / check / docs-facts 全绿。既有日期相关视觉快照失败已登记 M191-01 白名单（到期 2027-01-09）。
