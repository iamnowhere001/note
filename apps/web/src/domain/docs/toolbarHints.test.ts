import { describe, expect, it } from 'vitest';
import { toolbarHint } from './toolbarHints.ts';

describe('文档选区浮条提示（M109-01）', () => {
  it('macOS 用 ⌘ / ⌥ 键帽，Windows / Linux 用 Ctrl / Alt', () => {
    expect(toolbarHint('bold', 'mac')).toEqual({ label: '加粗', keys: ['⌘', 'B'], markdown: '**文本**' });
    expect(toolbarHint('bold', 'win')).toEqual({ label: '加粗', keys: ['Ctrl', 'B'], markdown: '**文本**' });
    expect(toolbarHint('strike', 'mac').keys).toEqual(['⌘', '⌥', 'X']);
    expect(toolbarHint('strike', 'win').keys).toEqual(['Ctrl', 'Alt', 'X']);
    expect(toolbarHint('underline', 'mac').keys).toEqual(['⌘', 'U']);
    expect(toolbarHint('underline', 'win').keys).toEqual(['Ctrl', 'U']);
    expect(toolbarHint('link', 'win').keys).toEqual(['Ctrl', 'K']);
    expect(toolbarHint('inline-code', 'win').keys).toEqual(['Ctrl', 'E']);
  });

  it('每个格式按钮给出真实 Markdown 语法，无快捷键 / 无 Markdown 的按钮留空', () => {
    expect(toolbarHint('italic', 'mac')).toEqual({ label: '斜体', keys: ['⌘', 'I'], markdown: '*文本*' });
    expect(toolbarHint('inline-code', 'mac')).toEqual({ label: '行内代码', keys: ['⌘', 'E'], markdown: '`文本`' });
    expect(toolbarHint('link', 'mac')).toEqual({ label: '插入链接', keys: ['⌘', 'K'], markdown: '[文本](网址)' });
    expect(toolbarHint('underline', 'win').markdown).toBe('<u>文本</u>');
    expect(toolbarHint('strike', 'win').markdown).toBe('~~文本~~');
    expect(toolbarHint('style', 'mac')).toEqual({ label: '段落样式', keys: [], markdown: null });
    expect(toolbarHint('color', 'win')).toEqual({ label: '字体颜色与背景颜色', keys: [], markdown: null });
    expect(toolbarHint('align', 'mac')).toEqual({ label: '对齐方式', keys: [], markdown: null });
    expect(toolbarHint('clear-format', 'mac')).toEqual({ label: '清除格式', keys: [], markdown: null });
  });
});
