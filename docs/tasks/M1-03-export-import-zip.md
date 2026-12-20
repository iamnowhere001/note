# M1-03 · 导出 ZIP / 导入 JSON（含 ZIP）

何时读我：实现/评审本地备份与恢复时。上游：v3.0 §3.9、§4.4、ADR-0005；依赖：M0-03。

## 目标
客户端离线导出 ZIP：`notes/YYYY-MM.md`（时间、正文、标签、图片相对路径）、`notes.json`（全量保真）、`manifest.json`（schema 版本、导出时间、计数、SHA-256 校验和）；导入支持旧 JSON 备份、新 `notes.json` 与导出 ZIP，导出→导入后计数一致。

## 非目标
不引入压缩库/运行时依赖（ZIP 用无依赖 store 模式实现）；不做服务端备份改动；图片二进制缓存尚未落地，`attachments/` 暂不写空文件。

## 验收标准（可测）
- [x] `export.test.ts`：ZIP 文件列表与读回、manifest 计数与 SHA-256、按月 Markdown 内容（不含已删除卡片）、导出→导入计数一致。
- [x] `parseBackupJson` 兼容对象/数组两种 notes 格式，非法内容抛出中文错误。
- [x] 设置页「导出全部数据（ZIP）」下载 `.zip`；「导入备份（JSON / ZIP）」按魔数识别 ZIP，覆盖本地并刷新。
- [x] 浏览器冒烟：导出下载 `note-backup-2026-12-19.zip` → 清空本地 → 导入同一 ZIP 恢复 1 张卡片。
- [x] `pnpm verify` 全绿（首屏预算未超）。

## 涉及文件（预期）
`apps/web/src/domain/transfer/zip.ts`、`apps/web/src/domain/transfer/export.ts`、`apps/web/src/store/snapshot.ts`、`apps/web/src/app/settingsActions.ts`、`apps/web/src/views/SettingsView.tsx`、`apps/web/src/design/copy.ts`。

## 实际改动与偏差
- 新增 `zip.ts`（CRC32 + store 读写，无依赖）；`manifest.json` 记录 `notes.json` 的 SHA-256。
- 导入同时支持 ZIP 与 JSON（超出卡面最低要求但复用同一解析路径，不增加依赖）。
- 图片二进制导出待附件存储落地后接入 `attachments/`。
