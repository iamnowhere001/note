import { describe, expect, it } from 'vitest';
import { countByCategory, filterByCategory, hasLink, isNoteCategory, noteMatchesCategory, type NoteCategory } from './categoryFilter.ts';

function note(partial: Partial<{ id: string; content: string; attachmentIds: string[]; deletedAt: number | null; createdAt: number }>) {
  return {
    id: partial.id ?? 'n1',
    content: partial.content ?? '',
    createdAt: partial.createdAt ?? 1,
    pinned: false,
    deletedAt: partial.deletedAt ?? null,
    conflictOf: null,
    attachmentIds: partial.attachmentIds ?? [],
  };
}

describe('全部笔记分类筛选', () => {
  it('无标签只命中正文里没有任何 #标签 的笔记（纯标签也算有标签）', () => {
    const notes = [
      note({ id: 'plain', content: '普通的一段话' }),
      note({ id: 'tagged', content: '读书笔记 #读书/认知' }),
      note({ id: 'tag-only', content: '#随手记' }),
      note({ id: 'hash', content: '井号不是标签 # 后面有空格' }),
    ];
    expect(filterByCategory(notes, 'untagged').map((n) => n.id)).toEqual(['plain', 'hash']);
  });

  it('有图片按附件 id 命中，有链接按 http(s) 正文命中', () => {
    const notes = [
      note({ id: 'img', content: '照片', attachmentIds: ['a1'] }),
      note({ id: 'link', content: '看看 https://example.com/a?b=1 这篇' }),
      note({ id: 'plain', content: '纯文字' }),
      note({ id: 'mention', content: '@[标题](note:abc) 引用笔记' }),
    ];
    expect(filterByCategory(notes, 'has-image').map((n) => n.id)).toEqual(['img']);
    expect(filterByCategory(notes, 'has-link').map((n) => n.id)).toEqual(['link']);
    expect(hasLink('http://localhost:8787')).toBe(true);
    expect(hasLink('ftp://example.com')).toBe(false);
  });

  it('排除回收站里的笔记，null 分类原样返回', () => {
    const notes = [
      note({ id: 'live', content: '文字' }),
      note({ id: 'trash', content: '文字', deletedAt: 9 }),
    ];
    expect(filterByCategory(notes, 'untagged').map((n) => n.id)).toEqual(['live']);
    expect(filterByCategory(notes, null)).toBe(notes);
  });

  it('分类键校验与单条匹配', () => {
    const categories: NoteCategory[] = ['untagged', 'has-image', 'has-link'];
    for (const key of categories) expect(isNoteCategory(key)).toBe(true);
    expect(isNoteCategory('has-video')).toBe(false);
    expect(noteMatchesCategory(note({ content: '#tag' }), 'untagged')).toBe(false);
  });

  it('分类计数只数未删除笔记，一条笔记可同时计入多个分类', () => {
    const notes = [
      note({ id: 'plain', content: '纯文字' }),
      note({ id: 'tagged', content: '读书 #读书' }),
      note({ id: 'img', content: '照片', attachmentIds: ['a1'] }),
      note({ id: 'both', content: '带图带链接 https://example.com', attachmentIds: ['a2'] }),
      note({ id: 'trash', content: '已删', attachmentIds: ['a3'], deletedAt: 9 }),
    ];
    expect(countByCategory(notes)).toEqual({ untagged: 3, 'has-image': 2, 'has-link': 1 });
    expect(countByCategory([])).toEqual({ untagged: 0, 'has-image': 0, 'has-link': 0 });
  });
});