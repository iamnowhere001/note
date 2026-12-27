import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COPY, tagSelectHeader } from '../../design/copy.ts';
import { NoteSelectBar, NoteSelectHead } from './NoteSelect.tsx';

const noop = () => undefined;

describe('笔记多选工具条', () => {
  it('顶部显示已选计数与全选 / 完成，无笔记时禁用全选', () => {
    const html = renderToStaticMarkup(
      createElement(NoteSelectHead, { count: 2, allSelected: false, hasNotes: true, onToggleAll: noop, onDone: noop }),
    );
    expect(html).toContain(tagSelectHeader(2));
    expect(html).toContain(COPY.tagSelectAll);
    expect(html).not.toContain('disabled');
    expect(html).toContain(COPY.tagSelectDone);

    const empty = renderToStaticMarkup(
      createElement(NoteSelectHead, { count: 0, allSelected: false, hasNotes: false, onToggleAll: noop, onDone: noop }),
    );
    expect(empty).toContain('disabled=""');
  });

  it('全选后顶部按钮变为取消全选', () => {
    const html = renderToStaticMarkup(
      createElement(NoteSelectHead, { count: 2, allSelected: true, hasNotes: true, onToggleAll: noop, onDone: noop }),
    );
    expect(html).toContain(COPY.tagSelectNone);
  });

  it('底部三个操作在未选中时禁用，复制成功后文案切到已复制', () => {
    const idle = renderToStaticMarkup(
      createElement(NoteSelectBar, { hasSelection: false, copied: false, onTag: noop, onCopy: noop, onDelete: noop }),
    );
    expect(idle).toContain(`aria-label="${COPY.tagPageMultiSelect}"`);
    expect(idle.match(/disabled=""/g)).toHaveLength(3);
    expect(idle).toContain(COPY.tagSelectCopy);

    const copied = renderToStaticMarkup(
      createElement(NoteSelectBar, { hasSelection: true, copied: true, onTag: noop, onCopy: noop, onDelete: noop }),
    );
    expect(copied).not.toContain('disabled');
    expect(copied).toContain(COPY.copied);
  });
});
