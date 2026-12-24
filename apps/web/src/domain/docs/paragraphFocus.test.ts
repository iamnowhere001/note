import { describe, expect, it } from 'vitest';
import { DARK, DERIVED_DARK, DERIVED_LIGHT, LIGHT } from '../../design/tokens.ts';
import { currentBlockIndex, dimMeetsContrast, dimmedBlockIndices } from './paragraphFocus.ts';

describe('段落聚焦纯逻辑（M68-04）', () => {
  it('当前块之外的所有顶层块变淡，当前块保持正常', () => {
    expect(dimmedBlockIndices(4, 1, true, false)).toEqual([0, 2, 3]);
    expect(dimmedBlockIndices(1, 0, true, false)).toEqual([]);
  });

  it('关闭或暂停（选区/滚动中）时不变淡', () => {
    expect(dimmedBlockIndices(4, 1, false, false)).toEqual([]);
    expect(dimmedBlockIndices(4, 1, true, true)).toEqual([]);
  });

  it('当前块索引越界时返回 -1（所有块正常）', () => {
    expect(currentBlockIndex(0, 0)).toBe(-1);
    expect(currentBlockIndex(3, 3)).toBe(-1);
    expect(currentBlockIndex(3, 2)).toBe(2);
  });

  it('弱色令牌 --docs-dim 在纸面与底色上保持 ≥4.5:1（浅/深）', () => {
    expect(dimMeetsContrast(DERIVED_LIGHT.inkMutedStrong, LIGHT.surface)).toBe(true);
    expect(dimMeetsContrast(DERIVED_LIGHT.inkMutedStrong, LIGHT.bg)).toBe(true);
    expect(dimMeetsContrast(DERIVED_DARK.inkMutedStrong, DARK.surface)).toBe(true);
    expect(dimMeetsContrast(DERIVED_DARK.inkMutedStrong, DARK.bg)).toBe(true);
  });
});
