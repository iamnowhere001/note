import { describe, expect, it } from 'vitest';
import { DOC_ICONS } from '@note/core';
import { PRESET_FALLBACK, PRESET_GLYPHS, presetGlyph } from './presetGlyphs.ts';

describe('预设图标图形字典（M79-01）', () => {
  it('48 个预设 emoji 全部有对应的彩色方块图形', () => {
    expect(DOC_ICONS).toHaveLength(48);
    for (const emoji of DOC_ICONS) {
      const glyph = PRESET_GLYPHS[emoji];
      expect(glyph, emoji).toBeDefined();
      expect((glyph?.paths?.length ?? 0) + (glyph?.circles?.length ?? 0), emoji).toBeGreaterThan(0);
    }
  });

  it('未知或历史遗留值降级为中性方块图形，不抛错', () => {
    expect(presetGlyph('🧋')).toBe(PRESET_FALLBACK);
    expect(PRESET_FALLBACK.paths?.length).toBeGreaterThan(0);
  });
});
