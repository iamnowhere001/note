# M0-04 · Agent 上下文层、验证脚本与开源门面

何时读我：实现/评审此卡时。上游：《Agent 协作与可持续迭代架构》§3–§9；依赖：M0-01–M0-03。

## 目标
让一个全新 Agent 会话只读仓库与一张任务卡就能完成工作：三层上下文（根 `AGENTS.md` ≤150 行 → 包/应用 `AGENTS.md` ≤60 行 → 任务卡 ≤80 行）、一条 `pnpm verify` 聚合守卫、6 条 ADR、体验不变量表、开源门面（README/CONTRIBUTING/SECURITY/CHANGELOG/PR 与 Issue 模板）与质量日志。

## 非目标
不引入额外 lint/格式化框架（先由 `scripts/verify/guards.mjs` 覆盖红线）；不配置远端 CI runner（workflow 壳可后续加）；不写产品新功能。

## 验收标准（可测）
- [x] `AGENTS.md` ≤ 150 行；5 个 `packages/*`/`apps/*` 下 `AGENTS.md` 各 ≤ 60 行；`docs/README.md` ≤ 40 行且列出所有文档。
- [x] `docs/adr/0001`–`0006` 六个文件，状态均为「采纳」。
- [x] `docs/product/invariants.md` 列出 E1–E10 与守卫位置/状态，无虚报（未落地标待落地）。
- [x] `docs/tasks/README.md` + M0-01–M0-06 六张卡，每张含 目标/非目标/可测验收/涉及文件/估时风险/尾注。
- [x] `pnpm verify:guards` 检查：单文件 ≤ 400 行、无 any/@ts-ignore/skip、无密钥、依赖方向、服务端无派生表、组件无裸色值。
- [x] `pnpm verify:ux`（tokens/copy 测试）与 `pnpm verify:budget`（首屏 gzip）可独立运行。
- [x] `pnpm verify` 一条命令全绿（守卫 + 全部 typecheck/test + sync 回归 + 契约骨架 + build + UX + budget）。
- [x] 开源门面：`README.md`、`CONTRIBUTING.md`、`SECURITY.md`、`CHANGELOG.md`、`.github/pull_request_template.md`、`.github/ISSUE_TEMPLATE/*`、`.github/CODEOWNERS`、`docs/metrics/agent-log.md` 首条记录。
- [x] 故意把 `tokens.ts` 某色值改坏或加 `any` 时，`pnpm verify` 能失败并给出带修复提示的错误。

## 涉及文件（预期）
`AGENTS.md`、`packages/*/AGENTS.md`、`apps/*/AGENTS.md`、`docs/**`、`scripts/verify/{guards,budget,pending}.mjs`、根 `package.json`、`.github/**`、`README.md`、`CONTRIBUTING.md`、`SECURITY.md`、`CHANGELOG.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：文档与实现漂移（尤其仓库布局与命令名），需以实际脚本为准。

## 实际改动与偏差
- 2026-12-19：落地根/包 `AGENTS.md`、6 条 ADR、不变量表、6 张 M0 卡、守卫与预算脚本、开源门面与质量日志。
- 架构文档模板中的 `packages/ui` 在当前 M0 尚未拆出：`tokens.ts`/`copy.ts` 暂放在 `apps/web/src/`，守卫仍以它们为唯一来源；拆出 `packages/ui` 时同步更新 AGENTS.md 与本卡。
- `test:e2e` 目前是明确打印 PENDING 的占位脚本；`test:contract` 指向 `@note/db`（`--passWithNoTests`），真实契约在 M0-06。
