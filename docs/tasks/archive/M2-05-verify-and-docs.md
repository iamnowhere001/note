# M2-05 · M2 收敛验证与文档收尾

何时读我：M2 收尾/评审时。上游：v3.0 §6.7、§7、§9.1；依赖：M2-01–M2-04。

## 目标
验证 M2 退出标准：§6.7 场景矩阵自动化全绿、两台设备（引擎模拟 macOS + 浏览器）经真实 Worker 收敛、`changes` 永不裁剪、R2 逻辑备份恢复到空实例计数一致、账号删除可用；更新 CHANGELOG、任务卡、度量日志。

## 非目标
不启用 DO 实时通知；不测真实 Cloudflare 免费账号 CPU（M0-05 待账号）；不做 release/dmg 打包。

## 验收标准（可测）
- [x] `pnpm test:sync`、`pnpm test:worker` 覆盖 §6.7 全部场景；双设备集成收敛含冲突、gone、设置、附件。
- [x] 备份→上传→恢复 SQL/计数对拍测试通过；账号删除后 D1/R2 清空、回到未初始化。
- [x] 任务卡 M2-01–M2-04 验收勾选并写「实际改动与偏差」；`CHANGELOG.md` Unreleased 更新；`docs/metrics/agent-log.md` 追加一行。
- [x] 如实记录未获取项（如真实 Cloudflare 账号、Tauri 真机 GUI 双端实测）。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`CHANGELOG.md`、`docs/tasks/README.md`、`docs/tasks/M2-*.md`、`docs/metrics/agent-log.md`、必要的集成测试文件。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：全量 `pnpm verify` 包含 Rust 契约（本机工具链可用性）与首屏预算。

## 实际改动与偏差
- §6.7 场景由 `matrix.test.ts`（6）、`sync.test.ts`（15）、`engine.integration.test.ts`（5）与 `packages/sync`（20）覆盖；双设备收敛用真实 Worker + 内存 D1/R2 模拟 macOS/浏览器引擎。
- 备份恢复 SQL 在真实服务端迁移建出的空库执行并核对计数；账号删除由 `api.test.ts` 覆盖 D1/R2 清空与回到未初始化。
- headless Chromium 冒烟验证输入台选图/预览/发送、卡片缩略图（IndexedDB）与原图灯箱 Esc 关闭、设置页加载；`pnpm verify` 全绿（Rust 契约 13 项通过；首屏 JS 184.9KB / CSS 9.0KB）。
- 未获取项（如实记录）：真实 Cloudflare 免费账号部署与 R2 恢复实跑；macOS Tauri 真机 + 浏览器 GUI 双端实测（桌面端仍本地模式，未启用远程同步）；远端附件上传/下载缓存的真实浏览器联调与 Playwright e2e 用例化。
