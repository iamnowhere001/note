# M64-02 · 修复 commit-msg 钩子 ADR 扫描并放宽改动规模上限

何时读我：修改提交守卫（`scripts/git-hooks*`）或改动规模红线时。上游：`docs/architecture/agent-governance-review.md` T0-4 / T1-3。

## 目标
修复 commit-msg 钩子读不到 HEAD 中 ADR 列表导致「ADR 不在 HEAD」误报的问题；把单提交有效改动上限从 15 文件 / 800 行放宽为 30 文件 / 2000 行，并让度量脚本共用同一份 `LIMITS`，避免守卫卡自己。

## 非目标
不改单卡、禁入库路径、`deploy/` 仅发版、ADR 先于实现这几条规则；不改单文件 ≤ 600 行红线。

## 验收标准（可测）
- [ ] `scripts/git-hooks/commit-msg` 用 `git ls-tree -r --name-only HEAD docs/adr` 收集 ADR 编号；真实提交引用已入库 ADR 不再误报
- [ ] `evaluateCommit` 对新 ADR 独立提交在说明里写自己的 `ADR-N` 不报「不在 HEAD」，新 ADR 与代码同 commit 仍被拦
- [ ] `LIMITS = { maxFiles: 30, maxLines: 2000 }`；`scripts/metrics-lib.mjs` 从 `git-hooks-lib.mjs` 导入 `LIMITS`
- [ ] 单测更新：31 文件 / 2100 行被拦，30 文件 / 2000 行放行；新增 ADR 自引用用例；`pnpm test:hooks`、`pnpm test:metrics` 通过
- [ ] `AGENTS.md`、`CONTRIBUTING.md`、`docs/commands.md`、`docs/architecture/agent-governance-review.md` 同步新阈值
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`scripts/git-hooks-lib.mjs`、`scripts/git-hooks-lib.test.mjs`、`scripts/git-hooks/commit-msg`、`scripts/metrics-lib.mjs`、文档若干。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：阈值放宽后大提交可一次通过，仍靠任务卡与 `pnpm verify` 把关。

## 实际改动与偏差
（完成后追加 ≤ 3 行）