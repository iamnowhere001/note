import { describe, expect, it } from 'vitest';
import { listedSelectedIds, nextSelection, selectionCopyText } from './multiSelect.ts';

describe('笔记多选逻辑', () => {
  it('选中 id 按当前可见列表顺序过滤，已不在列表里的选中项被忽略', () => {
    const selected = new Set(['c', 'a', 'gone']);
    expect(listedSelectedIds(['a', 'b', 'c'], selected)).toEqual(['a', 'c']);
    expect(listedSelectedIds([], selected)).toEqual([]);
  });

  it('单项切换往返还原，且不修改原集合', () => {
    const before = new Set(['a']);
    const added = nextSelection(before, 'b');
    expect([...added]).toEqual(['a', 'b']);
    expect([...before]).toEqual(['a']);
    expect([...nextSelection(added, 'a')]).toEqual(['b']);
  });

  it('复制文本按传入 id 顺序拼接，跳过未知 id 与纯空正文', () => {
    const notes = [
      { id: 'a', content: '  第一段  ' },
      { id: 'b', content: '   ' },
      { id: 'c', content: '第二段' },
    ];
    expect(selectionCopyText(notes, ['c', 'a', 'missing'])).toBe('第二段\n\n第一段');
    expect(selectionCopyText(notes, ['b'])).toBe('');
    expect(selectionCopyText(notes, [])).toBe('');
  });
});
