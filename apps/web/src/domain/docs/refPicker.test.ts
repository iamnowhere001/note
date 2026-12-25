import { describe, expect, it } from 'vitest';
import type { LocalDoc, LocalNote } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { refInsertMarkdown, searchRefOptions, summarizeCard } from './refPicker.ts';

function note(id: string, content: string, deletedAt: number | null = null): LocalNote {
  return {
    id,
    content,
    createdAt: 1,
    clientCreatedAt: 1,
    updatedAt: 2,
    pinned: false,
    deletedAt,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 1,
    neverSynced: false,
  };
}

function doc(id: string, title: string, content = '', deletedAt: number | null = null): LocalDoc {
  return {
    id,
    kbId: 'kb1',
    parentId: null,
    title,
    content,
    icon: null,
    sortOrder: 0,
    pinned: false,
    deletedAt,
    conflictOf: null,
    createdAt: 1,
    clientCreatedAt: 1,
    updatedAt: 2,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 1,
    neverSynced: false,
  } as LocalDoc;
}

describe('引用选择器搜索与插入源文本（M88-04）', () => {
  it('卡片摘要去标签、折叠空白、截断加省略号，空卡片给空态文案', () => {
    expect(summarizeCard('#标签  第一行\n第二行')).toBe('第一行 第二行');
    expect(summarizeCard('')).toBe(DOCS_COPY.noteEmbedEmpty);
    expect(summarizeCard('长'.repeat(40), 10)).toBe(`${'长'.repeat(10)}…`);
  });

  it('排除已删除、按内容/标题过滤、最多返回 8 条', () => {
    const notes = Array.from({ length: 11 }, (_, i) => note(`n${i}`, `卡片内容 ${i}`));
    notes.push(note('n-del', '已删除内容', 5));
    const list = searchRefOptions('note-ref', notes, [], '');
    expect(list).toHaveLength(8);
    expect(list.some((o) => o.id === 'n-del')).toBe(false);
    expect(searchRefOptions('note-embed', notes, [], '9').map((o) => o.id)).toEqual(['n9']);
    expect(searchRefOptions('note-ref', notes, [], '已删除')).toEqual([]);

    const docs = [doc('d1', '设计文档', '正文关键词'), doc('d2', '其他'), doc('d-del', '已删除', '', 9)];
    expect(searchRefOptions('doc-link', [], docs, '')).toEqual([
      { id: 'd1', label: '设计文档' },
      { id: 'd2', label: '其他' },
    ]);
    expect(searchRefOptions('doc-link', [], docs, '关键词').map((o) => o.id)).toEqual(['d1']);
    expect(searchRefOptions('doc-link', [], docs, '设计').map((o) => o.id)).toEqual(['d1']);
  });

  it('插入 Markdown：卡片引用 / 嵌入 / 文档内链，标签中的方括号被转义', () => {
    expect(refInsertMarkdown('note-ref', { id: 'n1', label: '摘要' })).toBe('[摘要](note:n1)');
    expect(refInsertMarkdown('note-embed', { id: 'n1', label: '摘要' })).toBe('![摘要](note:n1)');
    expect(refInsertMarkdown('doc-link', { id: 'd1', label: '标题' })).toBe('[标题](doc:d1)');
    expect(refInsertMarkdown('note-ref', { id: 'n1', label: 'a[b]' })).toBe('[a\\[b\\]](note:n1)');
  });
});
