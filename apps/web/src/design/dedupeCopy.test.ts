import { describe, expect, it } from 'vitest';
import {
  DEDUPE_COPY,
  dedupeActionLabel,
  dedupeConfirmText,
  dedupeDoneLabel,
  dedupeGroupMeta,
  dedupePartialLabel,
  dedupePreviewMore,
  dedupeScanMeta,
  dedupeUndoDoneLabel,
  dedupeUndoPartialLabel,
} from './dedupeCopy.ts';

describe('笔记去重文案模板', () => {
  it('扫描说明与分组预览：重复数量、图片、置顶与折叠提示都带数字', () => {
    expect(dedupeScanMeta(5379, 2)).toBe('已检查 5379 张普通卡片 · 发现 2 组重复');
    expect(dedupeScanMeta(5379, 0)).toBe('已检查 5379 张普通卡片，没有发现重复');
    expect(dedupeGroupMeta(1, 1, false)).toBe('保留 1 张 · 移入回收站 1 张 · 含 1 张图片');
    expect(dedupeGroupMeta(2, 0, true)).toBe('保留 1 张 · 移入回收站 2 张 · 置顶');
    expect(dedupePreviewMore(3)).toContain('3 组');
  });

  it('操作确认与结果：移入回收站可撤销，部分失败明确提示', () => {
    expect(dedupeActionLabel(12)).toBe('移入回收站（12 张）');
    expect(dedupeConfirmText(12, 3)).toContain('12 张重复卡片');
    expect(dedupeConfirmText(12, 3)).toContain('3 组各 1 张');
    expect(dedupeConfirmText(12, 3)).toContain('回收站恢复');
    expect(dedupeDoneLabel(12, 3)).toBe('已将 12 张重复卡片移入回收站，保留 3 组各 1 张。');
    expect(dedupePartialLabel(4)).toContain('4 张');
    expect(dedupeUndoDoneLabel(12)).toBe('已恢复 12 张卡片。');
    expect(dedupeUndoPartialLabel(4)).toContain('4 张');
    expect(DEDUPE_COPY.dedupeUndoFailed).toContain('回收站');
  });
});
