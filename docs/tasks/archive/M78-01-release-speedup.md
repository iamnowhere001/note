# M78-01 · 发版流程提速：E2E 并行 + 质量门去重 + 桌面与 E2E 并发

档位：L
何时读我：调整发版脚本、E2E 运行方式或排查发版耗时。上游：`docs/release.md`、`scripts/release-flow.mjs`；依赖：M12-03、T1-1。

## 目标

在不删减任何质量门（`verify` 全绿 + 全量 E2E 含 axe/视觉快照 + 桌面签名与产物校验）的前提下压缩发版墙钟时间：E2E 改用生产构建产物预览并多 worker 并行；`verify` 去掉重复的文档事实检查；桌面构建复用 turbo 缓存的 Web 构建并与 E2E 并发执行。

## 非目标

不改协议、schema、迁移、运行时依赖与发布产物清单；不动 `verify:guards`、预算、覆盖率阈值与发布对外动作（push / gh release / note-deploy）；不改签名与公证策略。只修复全量 E2E 暴露的两处既有界面/测试问题（设置同步页内导航滚到底高亮、漫步日期文字对比度与动画时序）。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | E2E 生产预览 + 多 worker 并行 + 动画/竞态稳定 | `e2e/playwright.config.ts`、`e2e/docs-writing.spec.ts`、`e2e/walk.spec.ts`、`e2e/experience.spec.ts` | 全量 `pnpm test:e2e` 152 通过 / 2 跳过 | 无 |
| 2 | 修复 E2E 暴露的既有缺陷：同步页内导航滚到底高亮、漫步日期对比度 | `apps/web/src/views/SettingsView.tsx`、`apps/web/src/styles/walk.css` | account-security 重复 6 次 + walk 3 用例 + 全量 E2E | 1 |
| 3 | `verify` 质量门去重 | `scripts/verify-parallel.mjs`、`docs/commands.md` | `pnpm verify` 输出 `verify:docs-facts` 仅一次 | 无 |
| 4 | 发版阶段编排 e2e + desktop 并发与 `--from`/`--skip` 语义 | `scripts/release-lib.mjs`、`scripts/release-lib.test.mjs`、`scripts/release-flow.mjs`、`docs/release.md` | `pnpm test:release`、`pnpm release --dry-run`、并发实跑 | 3 |
| 5 | 桌面构建复用 turbo 缓存的 Web 构建 | `apps/desktop/src-tauri/tauri.conf.json`、`apps/desktop/AGENTS.md` | 缓存命中实测 + `pnpm desktop:release` 实跑 | 3 |
| 6 | 文档同步与全量收尾 | 文档与任务卡 | `pnpm verify`、`pnpm verify:docs-facts` | 1–5 |

## 验收标准（可测）

- [x] `e2e/playwright.config.ts` 用 turbo 构建产物 + `vite preview` 启动服务，默认多 worker（本地按核数上限 4、GitHub Actions 为 2，`E2E_WORKERS` 可覆盖）且 `fullyParallel: true`；全量 `pnpm test:e2e` 0 失败（含 axe / 视觉快照）并实测耗时
- [x] `pnpm verify` 的 `verify:docs-facts` 只执行一次；`scripts/release-lib.test.mjs` 覆盖新阶段编排（默认 e2e + desktop 并发组、`--from` / `--skip` / `--no-e2e` 语义），`pnpm test:release` 通过
- [x] `pnpm release --dry-run` 输出新阶段顺序与并发组；`scripts/release-flow.mjs` 在 e2e + desktop 同时启用时并发执行，任一失败仍阻断 commit / publish，`--from` 续跑语义保持
- [x] 桌面构建的 `beforeBuildCommand` 走 turbo 缓存（`pnpm -w exec turbo run build --filter=@note/web`），缓存命中不重复 vite build，缓存未命中或产物过期仍会重新构建
- [x] 修复全量 E2E 暴露的既有问题：`docs-writing.spec.ts` 打字机竞态、`walk.spec.ts` 入场动画/日期对比度/随机起点死路假设、`experience.spec.ts` 44px 触控尺寸浮点断言、`SettingsView.tsx` 同步页内导航滚到底高亮；全量 E2E 通过且 `pnpm verify` 全绿
- [x] 文档同步：`docs/release.md`、`docs/commands.md`、`apps/desktop/AGENTS.md` 与新流程一致，`pnpm verify:docs-facts` 通过

## 涉及文件（预期）

`e2e/playwright.config.ts`、`e2e/docs-writing.spec.ts`、`e2e/walk.spec.ts`、`e2e/experience.spec.ts`、`apps/web/src/views/SettingsView.tsx`、`apps/web/src/styles/walk.css`、`scripts/verify-parallel.mjs`、`scripts/release-flow.mjs`、`scripts/release-lib.mjs`、`scripts/release-lib.test.mjs`、`apps/desktop/src-tauri/tauri.conf.json`、`docs/release.md`、`docs/commands.md`、`apps/desktop/AGENTS.md`、`docs/tasks/README.md`

## 规模 / 风险

L 档：跨发版脚本、E2E、Web 界面与样式、桌面配置共 15 个文件 + 本卡；风险：生产预览 + 并行会暴露既有动画时序假设，已逐项跑通并补稳定等待；并发构建与 E2E 同时占用 CPU，保留 `E2E_WORKERS` 覆盖入口。

## 验收证据

- 验收 1：`pnpm verify:full` 日志 `Running 154 tests using 4 workers` → `2 skipped / 152 passed (1.9m)`，总 `VERIFY_FULL_OK（共 119.2s）`；服务端由 `turbo run build --filter=@note/web` + `vite preview` 启动。
- 验收 2：`pnpm test:release` 16/16 通过（含新增 `planReleaseSteps` 用例）；`verify` 耗时表只有一行 `verify:docs-facts`（0.2s），`VERIFY_OK（共 7.8s）`。
- 验收 3：`pnpm release minor --dry-run --skip publish,deploy` 输出 `e2e → desktop` 与「并发：e2e + desktop（互不依赖，任一失败都会阻断后续阶段）」；`--from desktop` / `--no-e2e` / `--skip desktop` 计划由 `release-lib.test.mjs` 覆盖；`node scripts/release-flow.mjs --from e2e --skip bundle,commit,publish,deploy` 实跑通过：`[e2e + desktop] 完成（并发墙钟 111.2s：e2e 111.2s / desktop 8.6s）`；此前一次并发跑中 e2e 有失败时脚本输出 `✗ e2e 未通过` 并中断，未进入后续阶段。
- 验收 4：`pnpm desktop:release` 日志 `Running beforeBuildCommand …` → `FULL TURBO`，release 编译 1m02s、总 1:10.76，产出 `Note_0.1.6_aarch64.dmg` / `SHA256SUMS.txt` / `latest.json` / `Note.app.tar.gz(.sig)`（ad-hoc 未公证）。
- 验收 5：`docs-writing.spec.ts` 3 通过；`account-security.spec.ts:87 --repeat-each=6` 6 通过；`walk.spec.ts:27 --repeat-each=8` 8 通过；`experience.spec.ts:377 --repeat-each=6` 12/12 通过；`pnpm verify:full` 152 通过 / 2 跳过。
- 验收 6：`docs/release.md`、`docs/commands.md`、`apps/desktop/AGENTS.md` 已同步；`verify:docs-facts` 通过。

## 实际改动与偏差



改动：E2E 改生产构建 + `vite preview`、默认多 worker（本地核数上限 4 / GitHub Actions 2，`E2E_WORKERS` 覆盖）并 `fullyParallel`；`verify` 去掉重复的 `verify:docs-facts`；新增 `planReleaseSteps` 编排 e2e + desktop 并发并提前 turbo 构建一次 Web；桌面 `beforeBuildCommand` 改走 turbo 缓存；同步修复全量 E2E 暴露的既有问题（打字机动画竞态、漫步日期 4.34 对比度/入场动画扫描、漫步随机起点下的死路用例假设、触控目标 44px 浮点断言、设置同步页内导航滚到底高亮）。
偏差：实际改动 15 个文件 + 本卡，超出 M 档 12 文件阈值，按 L 档补拆解与验收证据；未改 Rust release profile（`codegen-units=1` + thin LTO 单跑编译约 1 分钟、与 E2E 并发时约 2 分钟，优先保证启动与运行质量）；未实际执行带 bump/commit/publish 的正式发版，只做了 `--dry-run` 与 `--from e2e --skip bundle,commit,publish,deploy` 的并发实跑。
改动：E2E 生产预览 + 多 worker（全量 1.9m）、verify 去重、发版 e2e+desktop 并发、桌面 beforeBuildCommand 复用 turbo 缓存；同步修复 5 处既有 E2E/界面稳定性问题。证据：pnpm verify:full 119.2s 全绿（verify 7.9s / E2E 111.3s），并发实跑 111.2s。
