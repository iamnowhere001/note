import { describe, expect, it } from 'vitest';
import { EDIT_ENTRY_IGNORE_SELECTOR, shouldEnterEditOnClick } from './editEntry.ts';

const base = { editing: false, button: 0, moved: false, matchesIgnored: false, hasSelection: false };

describe('阅读态点击进编辑判定（M88-06）', () => {
  it('普通左键点击正文进入编辑；编辑态 / 右键 / 拖选 / 已有选区不进入', () => {
    expect(shouldEnterEditOnClick(base)).toBe(true);
    expect(shouldEnterEditOnClick({ ...base, editing: true })).toBe(false);
    expect(shouldEnterEditOnClick({ ...base, button: 2 })).toBe(false);
    expect(shouldEnterEditOnClick({ ...base, moved: true })).toBe(false);
    expect(shouldEnterEditOnClick({ ...base, hasSelection: true })).toBe(false);
  });

  it('命中链接 / 卡片嵌入 / 标题锚点等忽略元素不进入编辑', () => {
    expect(shouldEnterEditOnClick({ ...base, matchesIgnored: true })).toBe(false);
    for (const sel of ['a', '.docs-note-embed', '.docs-note-ref', '.docs-doc-link', '.docs-heading', '.docs-code-copy', '.docs-table-wrap']) {
      expect(EDIT_ENTRY_IGNORE_SELECTOR.split(',')).toContain(sel);
    }
  });
});
