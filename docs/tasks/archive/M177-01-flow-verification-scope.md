# M177-01 · 任务执行流程验证裁剪落地（verify:scoped + screenshot --changed）

档位：M
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：实现/评审此卡时。上游：`docs/architecture/task-execution-flow.md` §3–§4；依赖：无。

## 目标
把「按改动类型选验证」从文档规则落成可执行命令：`pnpm verify:scoped`（`verify-parallel.mjs --scope auto`）按 git diff 自动跳过与本次改动无关的质量门步骤并打印裁剪记录；`pnpm screenshot --changed` 按 git diff 自动挑选相关截图场景。默认 `pnpm verify` 仍跑全量，裁剪是显式 opt-in。

## 非目标
不改 `pnpm verify` 默认步骤与任何阈值；不新增依赖；不做像素级 diff 工具（视觉快照由 `e2e/visual.spec.ts` 的 `toHaveScreenshot` 覆盖）；不改 `scripts/verify/*`。

## 验收标准（可测）
- [x] `scripts/verify-scope-lib.mjs` 纯函数：空 diff / 根配置 / 未映射路径 → 全量；`docs/` 改动只留 guards + docs-facts；纯样式改动不跑 test:desktop / test:contract / test:sync / coverage；`packages/core` 改动触发 sync / contract / coverage；`e2e/` 改动只留 guards（`node --test scripts/verify-scope-lib.test.mjs`）
- [x] `scripts/screenshot-changed-lib.mjs` 纯函数：SettingsView → settings 组场景；tokens.css → broad + 代表页；未映射 web 路径进 unmapped（`node --test scripts/screenshot-changed-lib.test.mjs`）
- [x] `pnpm verify:scoped --list` 按当前 diff 输出步骤与跳过清单；不带 `--scope` 的 `pnpm verify` 仍跑全量
- [x] `pnpm test:verify`、`pnpm verify:guards`、`pnpm verify:docs-facts` 通过

## 涉及文件（预期）
scripts/verify-scope-lib.mjs、scripts/verify-scope-lib.test.mjs、scripts/verify-parallel.mjs、scripts/screenshot-changed-lib.mjs、scripts/screenshot-changed-lib.test.mjs、scripts/screenshot.mjs、package.json、docs/commands.md、docs/architecture/task-execution-flow.md、AGENTS.md

## 规模 / 风险
约 11 文件 / 260 行；风险：裁剪误跳无关步骤 → 规则保守（未映射 / 根配置 / 空 diff 一律全量），默认仍全量。

## 实际改动与偏差

落地 verify:scoped（verify-parallel --scope auto + verify-scope-lib 9 例单测）与 screenshot --changed（screenshot-changed-lib 5 例单测）；默认 verify 仍全量，空 diff / 根配置 / 未映射路径一律全量。验证：test:verify 28 例通过、verify:docs-facts 通过、verify:guards 在本轮改动上通过（当前工作区另有并发会话的未跟踪卡 M178-01 触发 3 条 DOC_LINK，与本轮无关）；因工作区存在并发改动未跑全量 verify。
