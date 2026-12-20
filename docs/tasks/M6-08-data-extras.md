# M6-08 · 数据小补：flomo 图片、回收站倒计时与按标签导出

何时读我：实现/评审此卡时。上游：ROADMAP M6-08、v3.0 §3.6/§5.9；依赖：M4-01、M3-01、M2-04。

## 目标
补三处日常数据缺口：(1) flomo ZIP 导入时把归档内能对应到卡片的图片走现有图片处理管线（缩放/缩略图/SHA-256/附件 id）随卡片一起导入，HTML 单文件与远程图片继续计数提示；(2) 回收站卡片显示 30 天到期倒计时，永久删除改为就地二次确认；(3) 标签页支持把当前标签（按「含子标签 / 仅此标签」范围）导出为单个 Markdown 文件。

## 非目标
不改协议/服务端与 SQLite 迁移；不抓取远程图片；不改图片压缩/上传协议；不做导出全部标签的批量 ZIP；不改变回收站 30 天清理策略。

## 验收标准（可测）
- [ ] `flomo.test.ts`：HTML 解析收集卡片图片 src；ZIP 相对路径/目录解析出图片字节，远程 URL 与缺失文件计入未导入；导入预览 `readyImages / ignoredImages` 与单卡 9 张上限；确认导入把可处理图片作为附件随卡片写入并链接
- [ ] `trash.test.ts`：30 天到期时间、剩余天数、到期判定与边界；`MemoCard` 回收站显示倒计时，永久删除需二次确认（取消返回）
- [ ] `tagExport.test.ts`：按标签筛选（仅此标签 / 含子标签）、排除已删除、按时间排序、Markdown 内容与文件名净化
- [ ] 标签页「导出 Markdown」按当前范围下载（桌面端走 `save_backup`）
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`apps/web/src/domain/transfer/flomo-parse.ts`、`apps/web/src/domain/transfer/flomo.ts`、`apps/web/src/domain/transfer/flomo.test.ts`、`apps/web/src/domain/transfer/image-process.ts`、`apps/web/src/app/settingsActions.ts`、`apps/web/src/components/FlomoImportPanel.tsx`、`apps/web/src/domain/notes/trash.ts`（+测试）、`apps/web/src/components/MemoCard.tsx`、`apps/web/src/views/TrashView.tsx`、`apps/web/src/domain/tags/tagExport.ts`（+测试）、`apps/web/src/views/TagView.tsx`、`apps/web/src/App.tsx`、`apps/web/src/design/copy.ts`、`apps/web/src/design/settingsCopy.ts`、`apps/web/src/design/copy.test.ts`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：flomo ZIP 内图片路径与 HTML 相对路径需兼容（相对 HTML 所在目录、`..`/`./`、URL 编码与大小写）；图片处理在提交阶段动态加载，单张失败不丢卡片。

## 实际改动与偏差

完成：flomo ZIP 导入解析相对路径/同名回退的图片并走现有图片处理管线随卡片写入（单卡最多 9 张，单张失败不丢卡片，预览显示将导入/未导入数量）；回收站显示 30 天到期倒计时（封顶 30 天）并把永久删除改为就地二次确认；标签页支持按当前范围「导出 Markdown」（Web 下载、桌面端 save_backup），文件名净化。\n构建：首屏 JS 162.3KB / CSS 13.6KB，pnpm verify、E2E 关键路径/无障碍/视觉快照与新视图冒烟通过；协议与 SQLite 迁移未改。
