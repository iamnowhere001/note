# M137-01 · CI 门禁归位与桌面壳本地质量门

档位：M
何时读我：改 `.github/workflows/ci.yml`、`package.json` 的 e2e / desktop 测试脚本、`scripts/verify-parallel.mjs` 或桌面壳平台门控时。上游：`docs/commands.md`、`docs/release.md`。

## 目标
1. CI 回到可信：`rust` job 在 Linux 上变绿（仅 macOS 使用的代码不参与 Linux 编译告警），新增 `windows-latest` 的桌面壳 clippy job；`e2e` job 只跑 Linux 跨平台稳定子集（`pnpm test:e2e:ci`），全量 E2E 留在本地发版门。
2. 本地 `pnpm verify` 补上桌面壳 `cargo clippy --all-targets -- -D warnings` + `cargo test`（`pnpm test:desktop`），桌面壳不再只靠 CI 检查。
3. CI 支持 `workflow_dispatch`，便于在分支 / PR 上手动验证。

## 非目标
不改发版脚本与 Windows 发布触发方式（M137-02）；不修 Linux 上依赖 macOS 快捷键与视觉基线的文档编辑器 / 视觉快照用例；不改业务行为。

## 验收标准（可测）
- [x] `apps/desktop/src-tauri/src/quick/system.rs` / `tray.rs`：仅 macOS（或 macOS / Windows）使用的导入、常量与纯函数按平台标注；本机 `cargo clippy --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings` 通过且 `cargo test` 29 项通过
- [x] `pnpm test:desktop` 脚本存在并接入 `scripts/verify-parallel.mjs`；`pnpm verify` 全绿并打印 `test:desktop` 耗时
- [x] `.github/workflows/ci.yml`：`verify`、`rust`（ubuntu，两工程 clippy + test）、`rust-windows`（windows-latest，桌面壳 clippy）、`e2e`（`pnpm test:e2e:ci`）四个 job；`pnpm test:e2e:ci` 31 用例在本机通过
- [x] 把分支推上 GitHub 开 draft PR 实跑一轮 CI：四个 job 全部 success（CI 归位的验收证据）
- [x] `docs/commands.md` 同步；`pnpm verify` 全绿；提交信息引用 M137-01

## 涉及文件（预期）
改 `.github/workflows/ci.yml`、`package.json`、`scripts/verify-parallel.mjs`、`apps/desktop/src-tauri/src/quick/system.rs`、`apps/desktop/src-tauri/src/quick/tray.rs`、`docs/commands.md`、`docs/tasks/README.md`、`CHANGELOG.md`；新增 `docs/tasks/M137-01-ci-gate.md`。

## 规模 / 风险
约 9 文件 / 约 160 行。风险：中——Windows runner 首次 clippy 可能暴露 Windows 专属告警（在 PR 上实测后修）；Linux e2e 子集依赖前一版通过用例里的稳定文件，需实跑确认。

## 实际改动与偏差

CI 四个 job 恢复全绿（verify / rust / rust-windows / e2e 稳定子集），桌面壳 cargo clippy+test 并入本地 verify；顺手修复排序子菜单 hover 后点击竞态与 CI 测试超时。
