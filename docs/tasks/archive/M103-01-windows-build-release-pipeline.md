# M103-01 · Windows 桌面端构建与发布链路（GitHub Actions + latest.json 合并）

档位：M
何时读我：改 Windows 安装包构建、`scripts/windows-release*.mjs`、`.github/workflows/windows-desktop.yml` 或 `tauri.conf.json` 的 Windows/updater 配置时。上游：`docs/release.md`、`apps/desktop/AGENTS.md`。

## 目标
1. Windows 安装包由 GitHub Actions `windows-latest` 构建（本机只有 macOS，不做交叉编译）：手动触发只产出 workflow artifact；Release 发布后自动（或手动勾选）上传到同一个 GitHub Release，并把 `windows-x86_64` 条目合并进已有 `latest.json`（保留 macOS 条目与 `notes` / `pub_date`）。
2. 仓库内可本地验证的完整链路：产物发现与校验 → `SHA256SUMS-windows.txt` → `latest-windows.json` 片段 → `latest.json` 合并 → `publish` 步骤的 dry-run；脚本与纯函数有 `node --test` 单测。
3. 补齐 Windows 打包必要配置：`icon.ico`、NSIS `currentUser` 安装（免 UAC 自更新）、updater 静默安装；macOS 构建/发版行为不变。

## 非目标
不改 Rust 壳的 Windows 运行时适配（系统集成、单实例、`save_backup` 路径等，另立任务卡）；不改前端 Windows 平台文案；不在本卡发布到 GitHub / 不创建 GitHub Release；不改版本号与 README 下载段；不新增运行/开发依赖。

## 验收标准（可测）
- [x] `scripts/windows-release-lib.mjs` 纯函数单测（`node --test`）：产物发现按版本匹配且缺件报错、下载 URL 生成、`latest.json` 合并保留 darwin 条目 / 替换 windows 条目 / 版本不一致报错 / 不修改入参、片段清单形状
- [x] `scripts/windows-release.mjs` CLI：`prepare` / `merge` / `publish`（`--dry-run`）；临时目录端到端测试（模拟 `bundle/nsis` 产物 + 已有 `latest.json` → 校验和 + 合并后清单含两个平台）
- [x] 用本机真实 `target/release/bundle/latest.json` 做本地合并演练：合并后 `darwin-aarch64` 原样保留、新增 `windows-x86_64`，输出 JSON 合法
- [x] `.github/workflows/windows-desktop.yml`：`workflow_dispatch` 构建并上传 artifact（默认不上传 Release）；`release: published` 上传安装包/更新包/签名/校验和并最后覆盖上传合并后的 `latest.json`；缺签名 Secret 提前失败
- [x] `tauri.conf.json`：`icon.ico` 入图标列表、`bundle.windows.nsis.installMode=currentUser`、`plugins.updater.windows.installMode=quiet`；macOS `pnpm desktop:release --dry-run` 仍通过
- [x] 文档更新（`docs/release.md` Windows 章节、`docs/commands.md`）；`pnpm verify` 全绿

## 涉及文件（预期）
新增 `scripts/windows-release-lib.mjs`、`scripts/windows-release-lib.test.mjs`、`scripts/windows-release.mjs`、`scripts/windows-release.test.mjs`、`.github/workflows/windows-desktop.yml`、`apps/desktop/src-tauri/icons/icon.ico`；改 `apps/desktop/src-tauri/tauri.conf.json`、`apps/desktop/package.json`、`package.json`、`docs/release.md`、`docs/commands.md`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险
约 12 文件 / 约 400 行。风险：中——Windows 实际编译与 NSIS 产物名只能在 Actions/Windows 上最终确认，脚本用模式发现产物降低命名差异风险；本卡在 macOS 本地只验证脚本、合并演练、macOS 构建回归与质量门。

## 实际改动与偏差



- 实现：`scripts/windows-release-lib.mjs`（产物模式发现 / 校验和 / 清单片段 / 合并）、`scripts/windows-release.mjs`（`prepare|merge|publish|chain`）、`.github/workflows/windows-desktop.yml`；`tauri.conf.json` 仅新增 `icon.ico`、`bundle.windows`（NSIS `currentUser` + `downloadBootstrapper`）与 `plugins.updater.windows.installMode=quiet`，`bundle.targets` 仍为 `["app","dmg"]`，Windows 构建脚本显式 `tauri build --bundles nsis` 避免影响 macOS 打包。`icon.ico` 由 `docs/design/logo/note-logo-icon-1024.png` 经 `tauri icon` 生成后仅取 `.ico`，原 mac 图标未动。
- 验收证据：`pnpm test:release` 28/28 通过（含 7 个纯函数用例 + 5 个 CLI 端到端用例）；`pnpm desktop:release --dry-run` 通过；`pnpm --filter @note/desktop exec tauri build --debug --no-bundle` 通过（Tauri 成功解析新配置并产出 `target/debug/note-desktop`）；临时目录模拟 `bundle/nsis` 三件产物 + 真实 `target/release/bundle/latest.json` 执行 `pnpm desktop:release:win chain --bundle-dir <tmp> --existing target/release/bundle/latest.json --out <tmp>/out`：合并后 `platforms` 为 `["darwin-aarch64","windows-x86_64"]`、`darwin-aarch64` 与 `pub_date` 原样保留、三条 SHA-256 与文件实算一致，`publish` 仅打印 `gh` 计划；workflow YAML 解析通过（`on: [release, workflow_dispatch]`、job `windows`）；`pnpm verify` 全绿（9.2s，含 guards / docs-facts / test:release / build / verify:budget）。
- 偏差与遗留：未做真实 Windows 构建与 Release 上传（用户明确先不发布；需在 GitHub 配置 `TAURI_SIGNING_PRIVATE_KEY` / `_PASSWORD` 后由 `workflow_dispatch` 首跑确认 NSIS 实际产物名与清单合并）；未改 Windows 运行时适配（系统集成 / 单实例 / `HOME`→`USERPROFILE` / 菜单托盘 / 前端文案）与 README 下载段，另立任务卡；未做完整 macOS release 打包回归（仅 debug 无打包构建 + 发版 dry-run）。
Windows 构建发版链路落地：GitHub Actions 构建 NSIS 安装/更新包并生成校验和与 latest.json 片段，chain/merge 本地全链路演练通过，macOS 发版 dry-run 与 pnpm verify 全绿。Windows 运行时适配与真实发布留待后续。
- v0.2.1 首次真实 Windows runner 补验：Tauri 2 `tauri build --bundles nsis` 实际产物为 `Note_<version>_x64-setup.exe` 与 `Note_<version>_x64-setup.exe.sig`（安装包本身作为 NSIS 更新包，不再生成 `.nsis.zip`）；据此修正 `pickWindowsArtifacts`（兼容旧 zip 并回退到 exe）、校验和/上传去重、workflow artifact 通配符补 `*.sig`、`docs/release.md` 与 `apps/desktop/AGENTS.md` 产物说明；新增纯函数用例，`pnpm test:release` 29/29 与本地模拟 `chain` 验证通过。
