import { describe, expect, it } from 'vitest';
import { COPY, relatedCountLabel, relatedPercentLabel, relatedSharedTagTitle } from './copy.ts';

describe('相关笔记弹窗文案（relatedCopy）', () => {
  it('弹窗必需文案已并入 COPY 且非空', () => {
    const keys = [
      'relatedDialogTitle',
      'relatedDialogSub',
      'relatedPaneCurrent',
      'relatedPaneRelated',
      'relatedBack',
      'relatedBackHint',
      'relatedLocate',
      'relatedPromote',
      'relatedPromoteHint',
      'relatedSortHint',
      'relatedEmptyHint',
      'relatedMatchHint',
    ] as const;
    for (const key of keys) {
      expect(typeof COPY[key], `missing copy key: ${key}`).toBe('string');
      expect(COPY[key].trim().length, `empty copy key: ${key}`).toBeGreaterThan(0);
    }
  });

  it('数量、相关度与共同标签模板说人话', () => {
    expect(relatedCountLabel(0)).toBe('0 张');
    expect(relatedCountLabel(3)).toBe('3 张');
    expect(relatedPercentLabel(13)).toBe('相关度 13%');
    expect(relatedSharedTagTitle('读书')).toBe('共同标签 #读书');
  });
});