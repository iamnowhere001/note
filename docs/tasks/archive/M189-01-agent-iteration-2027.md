# M189-01 · Agent 协作与可持续迭代架构（2027）重构

档位：M
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：评审或调整本文的架构模型、批判结论与 2027 演进线时。上游：`docs/architecture/agent-iteration.md`、`agent-governance-2027.md`；依赖：无。

## 目标

基于 2026-12-19 → 2027-01-01 的真实迭代数据，批判性审慎原《Agent 协作开发与可持续迭代架构》的不足（失效路径 / 过期命令与阈值 / 重复模板 / 与权威文档职责重叠），重构为面向 2027 的架构文档：证据基线与体系指标 → 七条被否证的做法（P1–P7）→ 六条原则（A1–A6）→ 四层 + 一条主线架构（上下文 / 验证 / 自治 / 代谢）→ 2027 三条演进线 → 不做什么 → 修订记录；同步索引与总览对本文定位的描述。

## 非目标

不改任何规则、脚本、阈值与命令；不改 `AGENTS.md`、`task-execution-flow.md`、`agent-governance-2027.md` 的内容；不新增文档、不调整文档预算；不提交 `.miora` 等无关文件。

## 验收标准（可测）

- [x] `docs/architecture/agent-iteration.md` 207 行（≤ 450），头部含「何时读我 / 最近复核：2027-01」；`packages/ui`、`tests/ux`、`docs/design/` 只在 P3 作为历史证据出现，不再作为现行指引；根 / 包 `AGENTS.md` 模板、任务卡模板、ADR 模板、PR 模板与 M0 清单已删除（改链权威文档）
- [x] 时点数字（截至 2027-01-01）与当次实测一致：`pnpm metrics` 315 卡 / 432 提交 / 成本自报 32 / 大卡 113（缺规模说明 108）；`pnpm adr:review` 67 篇（采纳 64 / 废弃 3，待处理 62）；git 统计 291 个单测文件 / 77 个 E2E spec / 47 个 feat·fix 中 1 个漏标；`pnpm docs:budget` 5818 行 81%（重构前 6004 行 83%）
- [x] 批判 P1–P7 每条齐备「证据 → 判断（根因）→ 架构含义」；A1–A6、四层架构（§4.1–§4.4）、2027 三条演进线、不做什么、修订记录齐备
- [x] `docs/README.md` 索引行改为「Agent 协作与可持续迭代架构（2027 · 为什么）」并重写何时读；`docs/architecture/overview.md` 头部与目录树两处定位改为「协作与迭代架构（为什么）/ 2027 · 为什么与判据」，不再是「历史设计理念 / 初始设想」
- [x] `pnpm verify:guards`（GUARDS_OK，440 份文档无断链 / 孤儿）、`pnpm verify:docs-facts`（DOCS_FACTS_OK）通过；`pnpm docs:budget` 5818 行 81%（净减 186 行，总量不升）

## 涉及文件（预期）

`docs/architecture/agent-iteration.md`、`docs/README.md`、`docs/architecture/overview.md`、`docs/tasks/M189-01-agent-iteration-2027.md`、`docs/tasks/README.md`

## 规模 / 风险

约 3 文件，净减行（旧文 394 行 → 新文 207 行）；风险：文中数字为时点快照，正文注明「截至 2027-01-01」，避免被后续任务当长期阈值引用。

## 实际改动与偏差



- 重写 `docs/architecture/agent-iteration.md`（394 → 207 行）：删除与权威文档重复且已过期的模板 / 清单 / 路径 / 阈值；新增基线表、七条批判 P1–P7、六条原则 A1–A6、四层架构（上下文 / 验证 / 自治 / 代谢）与「什么绿说明什么」矩阵、2027 三条演进线、不做什么、修订记录。
- 同步 `docs/README.md` 索引行与 `docs/architecture/overview.md` 两处定位，把原「设计理念 / 初始设想」改为「2027 · 为什么与判据」。
- 验证：`pnpm verify:guards` GUARDS_OK、`pnpm verify:docs-facts` DOCS_FACTS_OK、`pnpm docs:budget` 5818/7200（81%）；`pnpm format:changed` 已跑。偏差：按 T1 文档只跑最小验证集（未跑 `pnpm verify`）。
重构 agent-iteration 为 2027 架构文档（批判 P1–P7 / 原则 A1–A6 / 四层架构 / 三条演进线），删除失效模板与清单；同步 docs 索引与 overview 定位；guard/docs-facts/docs:budget 通过（5818/7200，81%）
