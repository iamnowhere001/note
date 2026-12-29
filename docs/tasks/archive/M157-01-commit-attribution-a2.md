# M157-01 · 提交归因与 A2 审批痕迹（F1 + G2）

档位：M
何时读我：修改提交守卫（`scripts/git-hooks*`）、调整自治分级或提交信息规范时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) F1 / G2；用户 2026-12-29 拍板：A2 清单包含预算 / 阈值上调与发布 / 部署。

## 目标

`feat` / `fix` / `perf` / `refactor` 提交必须二选一：带任务卡号（`M\d+-\d+`）或 `[S]` 快线标记；改动 `scripts/verify/*` 或 `docs/spec/*` 的提交必须在提交信息里带 `A2-approved: <批准说明>`。同步更新自治分级文档（A0 / A1 / A2）与任务卡模板说明。

## 非目标

不做无卡号历史的回溯补标；不新增其他路径的 A2 拦截；不改提交规模上限。

## 验收标准（可测，每条须能指向证据）

- [x] `git-hooks-lib.mjs` 对无卡号且无 `[S]` 的 `feat` / `fix` / `perf` / `refactor` 提交报错，带卡号或 `[S]` 放行（`node --test scripts/git-hooks-lib.test.mjs` 中文用例）
- [x] 改动 `scripts/verify/*` 或 `docs/spec/*` 未带 `A2-approved:` 被拦截，带上后放行
- [x] `pnpm test:hooks` 全绿
- [x] `AGENTS.md`、`docs/tasks/README.md`、`docs/architecture/task-execution-flow.md`、`docs/commands.md` 写入 A0/A1/A2 分级表与提交归因规则
- [x] `pnpm verify` 全绿

## 涉及文件（预期）

`scripts/git-hooks-lib.mjs`、`scripts/git-hooks-lib.test.mjs`、`scripts/git-hooks/commit-msg`、`AGENTS.md`、`docs/tasks/README.md`、`docs/architecture/task-execution-flow.md`、`docs/commands.md`

## 规模 / 风险

约 7 文件 / 200 行；风险：新钩子对后续提交生效，本批提交需带卡号与 `A2-approved:`（含 `[S]` 快线情形）。

## 实际改动与偏差

完成：feat/fix/perf/refactor 提交需带卡号或 [S]；scripts/verify/* 与 docs/spec/* 改动需 A2-approved 痕迹；AGENTS/流程/任务卡模板/命令文档写入 A0–A2 分级。
验证：node --test scripts/git-hooks-lib.test.mjs（13 例）、pnpm verify 全绿。
