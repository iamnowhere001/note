import { describe, expect, it } from 'vitest';
import {
  alignAttribute,
  alignMarker,
  cssTextAlign,
  normalizeStoredAlign,
  parseAlignMarker,
  resolveBlockAlign,
} from './blockAlign.ts';

describe('块级对齐词法（ADR-0063）', () => {
  it('归一非默认对齐，左对齐与非法值视为默认', () => {
    expect(normalizeStoredAlign('center')).toBe('center');
    expect(normalizeStoredAlign(' RIGHT ')).toBe('right');
    expect(normalizeStoredAlign('justify')).toBe('justify');
    expect(normalizeStoredAlign('left')).toBeNull();
    expect(normalizeStoredAlign('middle')).toBeNull();
    expect(normalizeStoredAlign(null)).toBeNull();
    expect(resolveBlockAlign(null)).toBe('left');
    expect(resolveBlockAlign('center')).toBe('center');
    expect(resolveBlockAlign(42)).toBe('left');
  });

  it('严格解析块尾标记并生成规范标记', () => {
    expect(parseAlignMarker('<!--align:center-->')).toBe('center');
    expect(parseAlignMarker('<!-- align : right -->')).toBe('right');
    expect(parseAlignMarker('<!--align:justify-->')).toBe('justify');
    expect(parseAlignMarker('<!--align:left-->')).toBeNull();
    expect(parseAlignMarker('<!--align:middle-->')).toBeNull();
    expect(parseAlignMarker('<!--align:center-->后文')).toBeNull();
    expect(parseAlignMarker('<!-- other -->')).toBeNull();
    expect(alignMarker('center')).toBe('<!--align:center-->');
    expect(alignMarker('justify')).toBe('<!--align:justify-->');
  });

  it('从 HTML style / align 属性提取对齐', () => {
    expect(cssTextAlign('text-align: center; color: red')).toBe('center');
    expect(cssTextAlign('color:red;text-align:right')).toBe('right');
    expect(cssTextAlign('text-align: justify')).toBe('justify');
    expect(cssTextAlign('text-align: left')).toBeNull();
    expect(cssTextAlign('color:red')).toBeNull();
    expect(alignAttribute('CENTER')).toBe('center');
    expect(alignAttribute('right')).toBe('right');
    expect(alignAttribute('left')).toBeNull();
    expect(alignAttribute(undefined)).toBeNull();
  });
});
