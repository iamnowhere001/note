# M101-03 · 度量日志下线入库快照，改为本地按需生成（.metrics/agent-log.md）

档位：M
何时读我：调整 `scripts/metrics*.mjs`、`docs/metrics/` 或文档里关于 Agent 质量度量的说明时。上游：`docs/architecture/agent-iteration.md` §8。

## 目标
1. 下线入库的生成快照 `docs/metrics/agent-log.md`：它由 `pnpm metrics` 全量重算、不在 `verify` / CI 内，必然过期（2026-12-23 后停更 3 天 / 275 提交）；且随卡片增长已到 235 行，超过 `docs/` 200 行文档上限（`verify:docs-facts` 会拦截）。
2. `pnpm metrics` 保留为按需本地报告：输出改到 `.metrics/agent-log.md`（`.gitignore` 忽略），stdout 打印输出路径与摘要；`scripts/metrics-lib.mjs` 渲染头部标注「本地按需生成，不入库」，统计规则不变。
3. 保留 2026-12-19 手工记录 `docs/metrics/agent-log-2026-12.md` 与文档入口；同步 `docs/README.md`、`docs/commands.md`、`docs/architecture/{task-execution-flow,agent-iteration}.md`、`docs/tasks/README.md` 中对 `agent-log.md` 的说明，不留断链。

## 非目标
不改度量统计口径 / 阈值与 git 钩子；不新增 CI job；不删除 `scripts/metrics*` 与 `test:metrics`；不改 `agent-governance-review.md` 历史评审记录。

## 验收标准（可测）
- [x] 红：`scripts/metrics-lib.test.mjs` 新增「头部标注本地按需生成、不入库」断言，改渲染文案前失败
- [x] 绿：`pnpm metrics` 写入 `.metrics/agent-log.md`（被 gitignore，`git status` 干净），`pnpm test:metrics` 通过
- [x] `docs/metrics/agent-log.md` 已从仓库移除，`docs/` 无指向它的断链；`docs/README.md` 度量行指向仍存在的 `agent-log-2026-12.md`
- [x] `pnpm verify` → `VERIFY_OK`

## 验收证据
- 下线依据：改前重跑 `pnpm metrics` → 205 张卡 / 275 提交，生成物 235 行 > `docs/` 200 行文档上限（旧快照停在 2026-12-23，漏 70+ 提交）
- 红：`pnpm test:metrics` → 5 例中「renderMarkdown 标注自动生成并输出确定性表格」失败（缺「本地按需生成，不入库」）
- 绿：`pnpm test:metrics` → 5 pass / 0 fail；`pnpm metrics` → `METRICS_OK：205 张卡 / 275 个提交…报告写入 .metrics/agent-log.md（不入库）`；`git status` 未出现 `.metrics/`
- 文档：`git rm docs/metrics/agent-log.md` 后 `pnpm verify` → `VERIFY_OK（共 6.0s）`（含 `verify:guards` 断链 / 孤儿文档检查与 `test:docs-facts`）

## 涉及文件（预期）
`scripts/metrics.mjs`、`scripts/metrics-lib.mjs`、`scripts/metrics-lib.test.mjs`、`.gitignore`、删除 `docs/metrics/agent-log.md`、`docs/README.md`、`docs/commands.md`、`docs/architecture/task-execution-flow.md`、`docs/architecture/agent-iteration.md`、`docs/tasks/README.md`

## 规模 / 风险
约 11 文件 / 约 120 行（含删除 235 行生成物）。风险：低——度量改为按需生成本地文件，文档入口改指向手工历史记录；旧 `docs/metrics/agent-log.md` 仍可从 git 历史找回。

## 实际改动与偏差

下线入库的生成快照 docs/metrics/agent-log.md（重算后 235 行超 docs/ 200 行上限且必然过期）；pnpm metrics 改为写入本地 gitignored .metrics/agent-log.md 并在输出与渲染头部标注不入库；同步 commands / README / task-execution-flow / agent-iteration / tasks README 说明，保留手工历史 agent-log-2026-12.md 入口。
