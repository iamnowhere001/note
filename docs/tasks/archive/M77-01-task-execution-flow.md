# M77-01 · 任务执行流程分档：快线 / 标准 / 复杂拆解与验收证据

档位：M
何时读我：实现/评审任务执行流程（分档判定、复杂任务拆解与验收证据）时。上游：[任务执行流程](../../architecture/task-execution-flow.md)；依赖：治理方案 T0/T1。

## 目标

把「所有任务同一套流程」改为按档位执行（S 快线 / M 标准 / L 复杂）：小改不办仪式、复杂任务先拆解并按证据收尾；用 `close-card` 校验 L 档卡的拆解与验收证据。

## 非目标

不改任何产品功能、协议、schema 与数据迁移；不放宽红线守卫与测试；不新增运行时依赖。

## 验收标准（可测）

- [x] `docs/architecture/task-execution-flow.md` 定义三档判定、按档位上下文加载、L 档拆解/阶段门/证据/自审与失败模式防线，并在 `docs/README.md` 登记
- [x] 根 `AGENTS.md` 开工流程改为先定档并给出三档速查，命令与红线保持准确
- [x] `docs/tasks/README.md` 模板加入档位、拆解与依赖、验收证据，规则说明 S 快线不建卡
- [x] `close-card` 对 L 档卡缺少「拆解与依赖」或「验收证据」拒绝收尾（`--force` 可跳过），并有单测覆盖；修复 `--dry-run` 引用未定义变量
- [x] `pnpm check`、`pnpm test:close-card`、`pnpm verify` 通过

## 涉及文件（预期）

`AGENTS.md`、`docs/architecture/task-execution-flow.md`、`docs/architecture/overview.md`、`docs/README.md`、`docs/tasks/README.md`、`scripts/close-card.mjs`、`scripts/close-card-lib.mjs`、`scripts/close-card-lib.test.mjs`

## 规模 / 风险

M 档：约 8 个文档/脚本文件；风险：流程文档与 AGENTS/模板多处引用需保持单一事实源，避免规则互相冲突。

## 实际改动与偏差

改动：新增 docs/architecture/task-execution-flow.md 定义 S/M/L 三档、按档位上下文加载、L 档拆解/阶段门/验收证据/收尾自审与失败模式防线；AGENTS.md 与 docs/tasks/README.md 模板/规则同步为分档流程。偏差：close-card 仅对显式声明 `档位：L` 的卡校验拆解与证据（旧卡不追溯）；顺手修复 --dry-run 引用未定义 finalStatus。验证：pnpm check、test:close-card 通过，pnpm verify 随后执行。
