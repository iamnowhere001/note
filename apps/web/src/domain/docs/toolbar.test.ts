import { describe, expect, it } from 'vitest';
import {
  EMPTY_TOOLBAR_STATE,
  resolveToolbarBlock,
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

  it('行内标记取 strong / emphasis / strike_through / inlineCode 并集', () => {
    expect(resolveToolbarMarks([])).toEqual({ bold: false, italic: false, strike: false, inlineCode: false });
    expect(resolveToolbarMarks(['strong', 'link'])).toEqual({ bold: true, italic: false, strike: false, inlineCode: false });
    expect(resolveToolbarMarks(['emphasis', 'strike_through', 'inlineCode'])).toEqual({
      bold: false,
      italic: true,
      strike: true,
      inlineCode: true,
    });
  });

  it('同值比较用于避免无意义重渲染', () => {
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE })).toBe(true);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, block: 'h2' })).toBe(false);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, bold: true })).toBe(false);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, strike: true })).toBe(false);
    expect(sameToolbarState(EMPTY_TOOLBAR_STATE, { ...EMPTY_TOOLBAR_STATE, canUndo: true })).toBe(false);
  });
});