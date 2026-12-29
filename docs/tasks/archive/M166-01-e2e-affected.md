# M166-01 · E2E 受影响用例选择（E2）

档位：M
何时读我：调整 `pnpm test:e2e:affected` 的 diff→spec 映射规则或排查漏跑 E2E 时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) E2。

## 目标

新增 `pnpm test:e2e:affected`：由 git diff（默认相对 HEAD）+ 映射表选出受影响的 E2E spec + 冒烟 spec（critical-path / a11y）；未映射的源码改动给出提示并保留冒烟；`--list` 只列 spec 不执行；全量 `test:e2e` 仍是发版前与每日兜底。

## 非目标

不做静态 import 图（E2E 经浏览器访问，无直接模块 import）；不替代全量 E2E；不改 CI。

## 验收标准（可测，每条须能指向证据）

- [x] `scripts/e2e-affected-lib.mjs` 单测：docs / AI / settings / review 规则、改动 spec 自身命中、忽略非代码路径、未映射源码提示
- [x] `pnpm test:e2e:affected --list` 对真实改动输出 spec 列表与命中原因（不启动浏览器）
- [x] `package.json`、`docs/commands.md`、`AGENTS.md`、`docs/architecture/task-execution-flow.md` 写入命令与用途
- [x] `pnpm verify` 全绿

## 涉及文件（预期）

`scripts/e2e-affected-lib.mjs`、`scripts/e2e-affected-lib.test.mjs`、`scripts/e2e-affected.mjs`、`package.json`、`docs/commands.md`、`AGENTS.md`、`docs/architecture/task-execution-flow.md`

## 规模 / 风险

约 8 文件 / 180 行；风险：映射表漏配会少跑 spec（用冒烟 + 每周全量兜底，未映射源码会提示）。

## 实际改动与偏差

完成：新增 e2e-affected-lib（diff→spec 规则映射：docs / ai / review / learn / map / walk / search-tags / transfer / settings / notes / shared-broad，+ 冒烟 critical-path / a11y，未映射源码提示）与 e2e-affected 脚本（--list / --base）；package.json 增 test:e2e:affected；commands / AGENTS / 流程文档同步。
验证：e2e-affected-lib 3 例全过；pnpm test:e2e:affected --list 实测输出冒烟 spec；pnpm verify 全绿。
