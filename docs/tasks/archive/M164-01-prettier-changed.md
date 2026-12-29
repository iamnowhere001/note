# M164-01 · Prettier 改动文件检查（E4 之一）

档位：M
何时读我：调整 commit-msg 的 Prettier 检查、`pnpm format:changed` 或处理格式拦截时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) E4。

## 目标

commit-msg 钩子对暂存的改动文件跑 Prettier `--list-different`（只查改动文件，不整仓）；**新增文件或原本已格式化的文件被改乱时拦截**；存量未格式化文件（当前 742 个）只跳过、不一次强制改完；提供 `pnpm format:changed` 自动格式化本次改动文件。

## 非目标

不整仓格式化；不拦存量脏文件的普通修改（避免机械大 diff 与 600 行上限风险）；函数长度棘轮、copy 模块按 feature 重组留待后续卡。

## 验收标准（可测，每条须能指向证据）

- [x] `git-hooks-lib.formattableFiles` 单测：只保留存在且可格式化的扩展名（`pnpm test:hooks`）
- [x] 钩子拦截新增的未格式化文件；原本干净的文件被改乱时拦截；存量脏文件跳过并在 OK 行提示
- [x] `pnpm format:changed` 只格式化本次改动文件（新增脚本格式化后自身通过 Prettier）
- [x] `AGENTS.md`、`docs/commands.md`、`docs/architecture/task-execution-flow.md`、`CONTRIBUTING.md` 写入 Prettier 棘轮规则与命令
- [x] `pnpm test:hooks`、`pnpm verify` 全绿

## 涉及文件（预期）

`scripts/git-hooks-lib.mjs`、`scripts/git-hooks-lib.test.mjs`、`scripts/git-hooks/commit-msg`、`scripts/format-changed.mjs`、`package.json`、`AGENTS.md`、`docs/commands.md`、`docs/architecture/task-execution-flow.md`、`CONTRIBUTING.md`

## 规模 / 风险

约 9 文件 / 160 行；风险：钩子首次对新增文件强制 Prettier，存量未格式化文件不阻塞。

## 实际改动与偏差

完成：commit-msg 增 Prettier 棘轮（只查暂存改动文件；新增或 HEAD 原本干净的被改乱拦截，存量脏文件跳过）；git-hooks-lib 增 formattableFiles；新增 pnpm format:changed；AGENTS / commands / CONTRIBUTING / 流程文档同步。
验证：git-hooks 17 例全过；实测新增未格式化文件与干净文件被改乱均被拦截；pnpm verify 全绿。
