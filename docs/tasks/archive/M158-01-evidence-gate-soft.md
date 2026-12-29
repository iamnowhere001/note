# M158-01 · 证据门软记录与止红进 CI（G1 + Q1）

档位：M
何时读我：改 `scripts/verify-full.mjs`、`scripts/close-card*` 的证据校验或 CI E2E 子集时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) G1 / Q1；用户 2026-12-29 拍板：证据门先软记录不拦截（`gate.json` 照写，`close-card` 缺记录只告警）。

## 目标

`pnpm verify:full` 结束无论成败都写 `.metrics/gate.json`（head / ok / 失败步骤 / 失败用例 / bench / 时间）；`close-card` 对 M / L 卡读取该记录，缺失、未过或不属于当前 HEAD 时打印 `GATE_WARN` 软提示但不拒绝。把 `experience.spec.ts` 加入 CI E2E 子集，并在流程文档写清「红即停」。

## 非目标

不做硬熔断（不因缺失 / 过期 gate 拒绝收尾）；本轮不建 `e2e/known-fails.json` 白名单（等硬熔断拍板后再加）；不跑全量 `verify:full --bench`。

## 验收标准（可测，每条须能指向证据）

- [x] `verify-full.mjs` 写 `.metrics/gate.json`：成功与失败路径都落盘，字段含 `head` / `ok` / `failedSteps` / `failedCases` / `bench`
- [x] `close-card-lib.evaluateGate` 单测覆盖 missing / ok / stale / failed / 非 M·L 跳过（`pnpm test:close-card`）
- [x] `close-card` 对缺 gate / 过期 gate 打印 `GATE_WARN` 且不改变退出码（`--dry-run` 预览可见）
- [x] `package.json` 的 `test:e2e:ci` 含 `experience.spec.ts`；`docs/commands.md` 同步；`experience.spec.ts` 本机复跑 13/13 通过
- [x] 流程文档写入「红即停：`verify:full` 任一失败不得收尾」与 gate 软记录说明
- [x] `pnpm verify` 全绿

## 涉及文件（预期）

`scripts/verify-full.mjs`、`scripts/close-card-lib.mjs`、`scripts/close-card-lib.test.mjs`、`scripts/close-card.mjs`、`package.json`、`docs/commands.md`、`docs/architecture/task-execution-flow.md`

## 规模 / 风险

约 7 文件 / 200 行；风险：`gate.json` 位于 `.metrics/`（本地、不入库），CI 不依赖它；软提示不影响既有收尾流程。

## 实际改动与偏差

完成：verify:full 结束写 .metrics/gate.json（含失败步骤与失败目录名）；close-card 对 M/L 卡做 GATE_WARN 软校验；experience.spec.ts 加入 test:e2e:ci；流程文档写入红即停。
验证：pnpm test:close-card（11 例）、experience.spec 13/13、pnpm verify 15 步全绿；verify:full 实测记录 gate.json（trash.spec 无障碍偶发失败，单独复跑通过）。
