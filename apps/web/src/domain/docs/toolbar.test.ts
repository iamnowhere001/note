import { describe, expect, it } from 'vitest';
import { resolveBlockAlign } from './blockAlign.ts';
import {
  EMPTY_TOOLBAR_STATE,
  resolveToolbarBlock,
  resolveToolbarColors,
  resolveToolbarMarks,
  sameToolbarState,
} from './toolbar.ts';

describe('编辑工具条激活态（P0-5 / M71-03）', () => {
  it('段落/标题/列表/任务/引用/代码块按块与祖先链推导', () => {
    expect(resolveToolbarBlock({ current: 'paragraph', ancestors: [] })).toBe('paragraph');
    expect(resolveToolbarBlock({ current: 'heading', level: 1, ancestors: [] })).toBe('h1');
    expect(resolveToolbarBlock({ current: 'heading', level: 2, ancestors: [] })).toBe('h2');
    expect(resolveToolbarBlock({ current: 'heading', level: 3, ancestors: [] })).toBe('h3');
    expect(resolveToolbarBlock({ current: 'heading', level: 4, ancestors: [] })).toBe('h4');
    expect(resolveToolbarBlock({ current: 'heading', level: 5, ancestors: [] })).toBe('h5');
    expect(resolveToolbarBlock({ current: 'heading', level: 6, ancestors: [] })).toBe('h5');
    expect(resolveToolbarBlock({ current: 'paragraph', ancestors: ['bullet_list', 'list_item'] })).toBe('bullet');
    expect(resolveToolbarBlock({ current: 'paragraph', ancestors: ['bullet_list', 'list_item'], task: true })).toBe('task');
    expect(resolveToolbarBlock({ current: 'paragraph', ancestors: ['ordered_list', 'list_item'] })).toBe('ordered');
    expect(resolveToolbarBlock({ current: 'paragraph', ancestors: ['blockquote'] })).toBe('quote');
    expect(resolveToolbarBlock({ current: 'code_block', ancestors: [] })).toBe('code');
    // 引用里的列表：更内层祖先优先
    expect(resolveToolbarBlock({ current: 'paragraph', ancestors: ['bullet_list', 'blockquote'] })).toBe('bullet');
  });

  it('行内标记取 strong / emphasis / strike_through / inlineCode / underline 并集', () => {
    const none = { bold: false, italic: false, strike: false, inlineCode: false, underline: false };
    expect(resolveToolbarMarks([])).toEqual(none);
    expect(resolveToolbarMarks(['strong', 'link'])).toEqual({ ...none, bold: true });
    expect(resolveToolbarMarks(['emphasis', 'strike_through', 'inlineCode', 'underline'])).toEqual({
      bold: false,
      italic: true,
      strike: true,
      inlineCode: true,
      underline: true,
    });
  });

  it('行内颜色取 textColor / textBg 并归一 hex，非法属性视为未设置（M104-01）', () => {
    const mark = (name: string, attrs: Record<string, unknown>) => ({ type: { name }, attrs });
    expect(resolveToolbarColors([])).toEqual({ textColor: null, textBg: null });
    expect(resolveToolbarColors([mark('textColor', { color: '#D83931' }), mark('textBg', { color: '#FFF3C4' })])).toEqual({
      textColor: '#d83931',
      textBg: '#fff3c4',
    });
    expect(resolveToolbarColors([mark('textColor', { color: 'red' }), mark('textBg', { color: 42 })])).toEqual({
      textColor: null,
      textBg: null,
    });
  });

  it('块级对齐激活态：非默认对齐原样返回，其余回落左对齐（M151-01）', () => {
    expect(resolveBlockAlign('center')).toBe('center');
    expect(resolveBlockAlign('right')).toBe('right');
    expect(resolveBlockAlign('justify')).toBe('justify');
    expect(resolveBlockAlign(null)).toBe('left');
    expect(resolveBlockAlign('left')).toBe('left');
    expect(resolveBlockAlign('unknown')).toBe('left');
  });

  it('同值比较用于避免无意义重渲染', () => {
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE })).toBe(true);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, block: 'h2' })).toBe(false);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, align: 'center' })).toBe(false);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, bold: true })).toBe(false);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, strike: true })).toBe(false);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, underline: true })).toBe(false);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, textColor: '#d83931' })).toBe(false);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, textBg: '#fff3c4' })).toBe(false);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, canUndo: true })).toBe(false);
  });
});