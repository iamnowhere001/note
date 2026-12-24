import { describe, expect, it } from 'vitest';
import {
  TRANSFER_COPY,
  backupAttachmentsChip,
  backupCardImagesLabel,
  backupCharsChip,
  backupExportedAtLabel,
  backupFileMeta,
  backupIntegrityLabel,
  backupMergeImpact,
  backupNotesChip,
  backupRangeLabel,
  backupReplaceImpact,
  backupSchemaLabel,
  backupTagsChip,
  dataExportedSummary,
  dataLastExportDetail,
  dataMergedLabel,
  dataPackTrashChip,
  dataRestoredImagesLabel,
  flomoCardImagesLabel,
  flomoExpandMore,
  flomoProgressLabel,
  flomoResultLine,
  flomoSelectedLabel,
  formatTransferTime,
  transferExcerpt,
} from './transferCopy.ts';

describe('导入导出文案与格式化', () => {
  it('时间与摘要截断：本地时间按 YYYY-MM-DD HH:mm，长文截断不留尾随空格', () => {
    expect(formatTransferTime(new Date(2026, 11, 23, 9, 5).getTime())).toBe('2026-12-23 09:05');
    expect(transferExcerpt('  第一行\n\n第二行  ', 20)).toBe('第一行 第二行');
    expect(transferExcerpt('abcdef', 4)).toBe('abcd…');
    expect(transferExcerpt('abcd', 4)).toBe('abcd');
  });

  it('导出概况：回收站提示、文件名与大小、上次导出详情', () => {
    expect(dataPackTrashChip(2)).toBe('含回收站 2 条');
    expect(dataExportedSummary('note-backup.zip', 2048)).toBe('已导出 note-backup.zip（2 KB）');
    expect(dataExportedSummary('note-backup.zip')).toBe('已导出 note-backup.zip');
    expect(dataLastExportDetail(null)).toBe('');
    expect(dataLastExportDetail({ filename: null, bytes: null })).toBe('');
    expect(dataLastExportDetail({ filename: 'a.zip', bytes: 2048 })).toBe(' · a.zip（2 KB）');
    expect(dataLastExportDetail({ filename: 'a.zip', bytes: null })).toBe(' · a.zip');
  });

  it('备份预览标签：格式、导出时间、校验、笔记/字数/标签/图片与时间范围', () => {
    expect(backupFileMeta('2 KB', 'zip')).toBe('2 KB · ZIP 备份');
    expect(backupFileMeta('2 KB', 'json')).toBe('2 KB · JSON 备份');
    expect(backupExportedAtLabel(null)).toBe('未记录导出时间');
    expect(backupExportedAtLabel(new Date(2026, 11, 23, 9, 5).getTime())).toBe('导出时间：2026-12-23 09:05');
    expect(backupSchemaLabel(1)).toBe('格式 v1');
    expect(backupSchemaLabel(null)).toBe('');
    expect(backupIntegrityLabel('ok', 'zip')).toBe('完整性校验通过');
    expect(backupIntegrityLabel('mismatch', 'zip')).toContain('校验不匹配');
    expect(backupIntegrityLabel('none', 'zip')).toBe('未包含校验信息');
    expect(backupIntegrityLabel('none', 'json')).toBe('JSON 备份不含校验和');
    expect(backupNotesChip(2, 0)).toBe('笔记 2 条');
    expect(backupNotesChip(2, 1)).toBe('笔记 2 条 · 回收站 1 条');
    expect(backupCharsChip(1234)).toBe('正文 1,234 字');
    expect(backupTagsChip(3)).toBe('标签 3 个');
    expect(backupAttachmentsChip(0, 0, 0, 'zip')).toBe('图片 0 张');
    expect(backupAttachmentsChip(3, 3, 0, 'zip')).toBe('图片 3 张（压缩包含 3 张）');
    expect(backupAttachmentsChip(3, 2, 1, 'zip')).toBe('图片 3 张（压缩包含 2 张，缺 1 张）');
    expect(backupAttachmentsChip(2, 0, 2, 'json')).toBe('图片 2 张（JSON 不含图片）');
    expect(backupAttachmentsChip(2, 0, 2, 'zip')).toBe('图片 2 张（压缩包内缺少）');
    expect(backupRangeLabel(null, null)).toBe('');
    const a = new Date(2026, 11, 1).getTime();
    const b = new Date(2026, 11, 23).getTime();
    expect(backupRangeLabel(a, b)).toBe('时间范围：2026-12');
    expect(backupRangeLabel(new Date(2024, 2, 1).getTime(), b)).toBe('时间范围：2024-03 至 2026-12');
    expect(backupCardImagesLabel(0)).toBe('');
    expect(backupCardImagesLabel(2)).toBe('含 2 张图片');
  });

  it('导入影响与结果文案：覆盖/合并、图片恢复、flomo 选择与进度', () => {
    expect(backupReplaceImpact(0, 0)).toContain('没有本地笔记');
    expect(backupReplaceImpact(3, 0)).toBe('将替换本机现有的 3 条笔记。');
    expect(backupReplaceImpact(3, 2)).toBe('将替换本机现有的 3 条笔记与 2 张图片引用。');
    expect(backupMergeImpact({ add: 2, skippedExisting: 0, skippedDuplicate: 0, skippedTrashed: 0 })).toBe('将新增 2 条笔记。');
    expect(
      backupMergeImpact({ add: 2, skippedExisting: 1, skippedDuplicate: 2, skippedTrashed: 3 }),
    ).toBe('将新增 2 条笔记，跳过已有或重复 3 条，忽略回收站 3 条。');
    expect(dataMergedLabel(2, 0)).toBe('已合并导入 2 条笔记。');
    expect(dataMergedLabel(2, 3)).toBe('已合并导入 2 条笔记，跳过 3 条已有笔记。');
    expect(dataRestoredImagesLabel(0, 0)).toBe('');
    expect(dataRestoredImagesLabel(2, 0)).toBe('已恢复 2 张图片到本机。');
    expect(dataRestoredImagesLabel(2, 1)).toBe('已恢复 2 张图片到本机。 另有 1 张图片未包含在备份中。');
    expect(dataRestoredImagesLabel(0, 1)).toBe('另有 1 张图片未包含在备份中。');
    expect(flomoSelectedLabel(3, 5)).toBe('已选 3 / 5 条');
    expect(flomoCardImagesLabel(0)).toBe('');
    expect(flomoCardImagesLabel(2)).toBe('含 2 张图片');
    expect(flomoExpandMore(7)).toBe('展开其余 7 条');
    expect(flomoProgressLabel(2, 9)).toBe('正在写入 2 / 9 条…');
    expect(flomoResultLine(4)).toContain('已导入 4 条笔记');
    expect(TRANSFER_COPY.backupModeMerge).toBe('合并导入');
  });
});
