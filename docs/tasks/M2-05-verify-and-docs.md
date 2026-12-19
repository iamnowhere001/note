# M2-05 · M2 收敛验证与文档收尾

何时读我：M2 收尾/评审时。上游：v3.0 §6.7、§7、§9.1；依赖：M2-01–M2-04。

## 目标
验证 M2 退出标准：§6.7 场景矩阵自动化全绿、两台设备（引擎模拟 macOS + 浏览器）经真实 Worker 收敛、`changes` 永不裁剪、R2 逻辑备份恢复到空实例计数一致、账号删除可用；更新 CHANGELOG、任务卡、度量日志。

## 非目标
不启用 DO 实时通知；不测真实 Cloudflare 免费账号 CPU（M0-05 待账号）；不做 release/dmg 打包。

## 验收标准（可测）
- [ ] `pnpm test:sync`、`pnpm test:worker` 覆盖 §6.7 全部场景；双设备集成收敛含冲突、gone、设置、附件。
- [ ] 备份→上传→恢复 SQL/计数对拍测试通过；账号删除后 D1/R2 清空、回到未初始化。
- [ ] 任务卡 M2-01–M2-04 验收勾选并写「实际改动与偏差」；`CHANGELOG.md` Unreleased 更新；`docs/metrics/agent-log.md` 追加一行。
- [ ] 如实记录未获取项（如真实 Cloudflare 账号、Tauri 真机 GUI 双端实测）。
- [ ] `pnpm verify` 全绿。

## 涉及文件（预期）
`CHANGELOG.md`、`docs/tasks/README.md`、`docs/tasks/M2-*.md`、`docs/metrics/agent-log.md`、必要的集成测试文件。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：全量 `pnpm verify` 包含 Rust 契约（本机工具链可用性）与首屏预算。

## 实际改动与偏差
（完成后追加 ≤ 3 行）
