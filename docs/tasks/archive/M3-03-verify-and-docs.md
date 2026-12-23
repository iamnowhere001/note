# M3-03 · M3 收敛验证与文档收尾

何时读我：M3 收尾/评审时。上游：v3.0 §9.1 M3；依赖：M3-01、M3-02。

## 目标
汇总 M3 验收：自动化测试与 `pnpm verify` 全绿、桌面构建/冒烟结果如实记录、更新任务卡尾注、`CHANGELOG.md`、`docs/tasks/README.md`、`docs/README.md`、`docs/product/invariants.md`、`docs/metrics/agent-log.md` 与包级 `AGENTS.md`。

## 非目标
不做 release/dmg 打包、签名公证；不开启 M4 性能/可访问性审计与真实账号实测。

## 验收标准（可测）
- [x] M3-01、M3-02 验收项勾选并写「实际改动与偏差」。
- [x] `CHANGELOG.md` Unreleased 记录 M3 改动与未获取项；`docs/metrics/agent-log.md` 追加一行。
- [x] `pnpm verify` 全绿（含预算与 Rust 契约）。
- [x] 未获取项如实记录，不虚构为已完成。

## 涉及文件（预期）
`CHANGELOG.md`、`docs/tasks/README.md`、`docs/tasks/M3-*.md`、`docs/README.md`、`docs/product/invariants.md`、`docs/metrics/agent-log.md`、`apps/desktop/AGENTS.md`、`apps/web/AGENTS.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：桌面 debug 构建耗时与磁盘空间。

## 实际改动与偏差
- `pnpm verify` 全绿（guards 204 文件、core 40、web 91、worker/sync、Rust 契约 13 项、构建与 UX/预算：JS 188.8KB / CSS 9.1KB）。
- 文档：新增 ADR-0009/0010 与 M3-01–03 任务卡；更新 `docs/tasks/README.md`、`docs/README.md`、`docs/product/invariants.md`、`apps/desktop/AGENTS.md`、`apps/web/AGENTS.md`、`CHANGELOG.md`、`docs/metrics/agent-log.md`。
- 未获取项如实记录：真实桌面 GUI 的托盘/全局快捷键/失焦隐藏/深链预填可视化走查（权限受限）；release/dmg 打包与签名未做。
