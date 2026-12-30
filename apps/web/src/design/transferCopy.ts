/** 设置 › 导入导出专属文案与格式化（仅懒加载设置视图引用；避免撑大首屏 COPY 与超行数红线） */
import { formatStorageBytes } from './formatBytes.ts';

export type TransferContainer = 'zip' | 'json';
export type TransferIntegrity = 'ok' | 'mismatch' | 'none';

export const TRANSFER_COPY = {
  backupPreviewTitle: '备份内容预览',
  backupSummaryLabel: '备份概况',
  backupPreviewEmpty: '备份里没有未删除的笔记。',
  backupModeLabel: '导入方式',
  backupModeReplace: '覆盖恢复',
  backupModeReplaceDesc: '用备份替换本机现有笔记与图片，无法撤销。',
  backupModeMerge: '合并导入',
  backupMergeEmpty: '备份里没有本机缺少的笔记，无需合并。',
  backupExportFirst: '先导出当前备份',
  backupDropHint: '松开即可检查这个备份文件',
  backupImportMore: '预览只显示最近 3 条未删除笔记；完整内容以导入后为准。',
  backupMergeNote: '保留本机现有笔记与设置；新增笔记会进入同步队列，不会删除或改写本机已有内容。',
  backupPinnedLabel: '置顶',
  backupProgressIncluded:
    '备份包含本机进度（学习、回顾、问句、漫步）：覆盖恢复会一并替换本机进度，合并导入只并入本机尚未有的部分；不含 AI 缓存与大模型密钥。',
  backupProgressMissing: '这份备份不含本机进度（学习、回顾、问句、漫步）；导入不会改动本机现有进度。',
  flomoDropHint: '松开即可解析 flomo 导出包',
  flomoCollapse: '收起预览',
  flomoSelectAll: '全选',
  flomoClearSelection: '取消全选',
  flomoSelectGroupLabel: '选择要导入的笔记',
  flomoResultPrefix: '本次导入完成',
} as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function monthKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function formatTransferTime(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** 预览正文截断：保留空白缩成单空格，避免长文撑破设置弹窗 */
export function transferExcerpt(text: string, max = 120): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  const chars = Array.from(normalized);
  return chars.length > max ? `${chars.slice(0, max).join('').trimEnd()}…` : normalized;
}

export function dataPackTrashChip(trashed: number): string {
  return `含回收站 ${trashed} 条`;
}

export function dataExportedSummary(filename: string, bytes?: number): string {
  if (typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0) {
    return `已导出 ${filename}（${formatStorageBytes(bytes)}）`;
  }
  return `已导出 ${filename}`;
}

export function dataLastExportDetail(info: { filename: string | null; bytes: number | null } | null): string {
  if (!info?.filename) return '';
  const size = typeof info.bytes === 'number' && info.bytes > 0 ? `（${formatStorageBytes(info.bytes)}）` : '';
  return ` · ${info.filename}${size}`;
}

export function backupFileMeta(sizeText: string, container: TransferContainer): string {
  return `${sizeText} · ${container === 'zip' ? 'ZIP 备份' : 'JSON 备份'}`;
}

export function backupExportedAtLabel(ts: number | null): string {
  return ts === null ? '未记录导出时间' : `导出时间：${formatTransferTime(ts)}`;
}

export function backupSchemaLabel(schemaVersion: number | null): string {
  return typeof schemaVersion === 'number' && schemaVersion > 0 ? `格式 v${schemaVersion}` : '';
}

export function backupIntegrityLabel(integrity: TransferIntegrity, container: TransferContainer): string {
  if (integrity === 'ok') return '完整性校验通过';
  if (integrity === 'mismatch') return '校验不匹配：文件可能已损坏或被修改';
  return container === 'json' ? 'JSON 备份不含校验和' : '未包含校验信息';
}

export function backupNotesChip(active: number, trashed: number): string {
  return trashed > 0 ? `笔记 ${active} 条 · 回收站 ${trashed} 条` : `笔记 ${active} 条`;
}

export function backupDocsChip(knowledgeBases: number, docs: number): string {
  return `知识库 ${Math.max(0, knowledgeBases)} 个 · 文档 ${Math.max(0, docs)} 篇`;
}

export function backupProgressChip(count: number): string {
  return `本机进度 ${Math.max(0, Math.round(count))} 项`;
}

export function backupCharsChip(chars: number): string {
  return `正文 ${Math.max(0, Math.round(chars)).toLocaleString('zh-CN')} 字`;
}

export function backupTagsChip(count: number): string {
  return `标签 ${Math.max(0, Math.round(count))} 个`;
}

export function backupAttachmentsChip(
  referenced: number,
  bundled: number,
  missing: number,
  container: TransferContainer,
): string {
  if (referenced <= 0) return '图片 0 张';
  if (bundled > 0) {
    return missing > 0
      ? `图片 ${referenced} 张（压缩包含 ${bundled} 张，缺 ${missing} 张）`
      : `图片 ${referenced} 张（压缩包含 ${bundled} 张）`;
  }
  if (container === 'json') return `图片 ${referenced} 张（JSON 不含图片）`;
  return `图片 ${referenced} 张（压缩包内缺少）`;
}

export function backupRangeLabel(oldestAt: number | null, newestAt: number | null): string {
  if (oldestAt === null || newestAt === null) return '';
  const start = monthKey(oldestAt);
  const end = monthKey(newestAt);
  return start === end ? `时间范围：${start}` : `时间范围：${start} 至 ${end}`;
}

export function backupCardImagesLabel(count: number): string {
  return count > 0 ? `含 ${count} 张图片` : '';
}

export function backupReplaceImpact(localNotes: number, localImages: number): string {
  if (localNotes <= 0 && localImages <= 0) return '这台设备目前没有本地笔记，导入后将写入备份内容。';
  const notes = Math.max(0, Math.round(localNotes));
  const images = Math.max(0, Math.round(localImages));
  return images > 0
    ? `将替换本机现有的 ${notes} 条笔记与 ${images} 张图片引用。`
    : `将替换本机现有的 ${notes} 条笔记。`;
}

export function backupMergeImpact(summary: {
  add: number;
  skippedExisting: number;
  skippedDuplicate: number;
  skippedTrashed: number;
}): string {
  const parts = [`将新增 ${Math.max(0, summary.add)} 条笔记`];
  const skipped = Math.max(0, summary.skippedExisting + summary.skippedDuplicate);
  if (skipped > 0) parts.push(`跳过已有或重复 ${skipped} 条`);
  if (summary.skippedTrashed > 0) parts.push(`忽略回收站 ${summary.skippedTrashed} 条`);
  return `${parts.join('，')}。`;
}

export function dataMergedLabel(added: number, skipped: number): string {
  const base = `已合并导入 ${Math.max(0, added)} 条笔记`;
  return skipped > 0 ? `${base}，跳过 ${skipped} 条已有笔记。` : `${base}。`;
}

export function dataRestoredImagesLabel(restored: number, missing: number): string {
  const parts: string[] = [];
  if (restored > 0) parts.push(`已恢复 ${restored} 张图片到本机。`);
  if (missing > 0) parts.push(`另有 ${missing} 张图片未包含在备份中。`);
  return parts.join(' ');
}

export function flomoSelectedLabel(selected: number, total: number): string {
  return `已选 ${Math.max(0, selected)} / ${Math.max(0, total)} 条`;
}

export function flomoCardImagesLabel(count: number): string {
  return count > 0 ? `含 ${count} 张图片` : '';
}

export function flomoExpandMore(hidden: number): string {
  return `展开其余 ${Math.max(0, hidden)} 条`;
}

export function flomoProgressLabel(done: number, total: number): string {
  return `正在写入 ${Math.max(0, done)} / ${Math.max(0, total)} 条…`;
}

export function flomoResultLine(imported: number): string {
  return `${TRANSFER_COPY.flomoResultPrefix}：已导入 ${Math.max(0, imported)} 条笔记。`;
}
