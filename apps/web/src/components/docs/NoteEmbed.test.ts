import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { LocalNote } from '@note/sync';
import { NoteEmbed } from './NoteEmbed.tsx';

function makeNote(over: Partial<LocalNote> = {}): LocalNote {
  return {
    id: 'n1',
    content: '这是摘要内容 #工作 #项目',
    createdAt: new Date(2026, 11, 24, 10, 30).getTime(),
    clientCreatedAt: 0,
    updatedAt: 0,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
    ...over,
  };
}

describe('文档内嵌卡片块', () => {
  it('展示摘要、标签、时间并链接回原卡片', () => {
    const html = renderToStaticMarkup(createElement(NoteEmbed, { noteId: 'n1', label: '标题', note: makeNote() }));
    expect(html).toContain('href="#/note/n1"');
    expect(html).toContain('这是摘要内容');
    expect(html).toContain('#工作');
    expect(html).toContain('#项目');
    expect(html).not.toContain('这是摘要内容 #工作');
    expect(html).toContain('2026-12-24 10:30');
    expect(html).toContain('打开原卡片');
  });

  it('已删除卡片显示「原卡片已删除」占位；不渲染原摘要', () => {
    const html = renderToStaticMarkup(
      createElement(NoteEmbed, { noteId: 'n1', label: '', note: makeNote({ deletedAt: 123 }) }),
    );
    expect(html).toContain('原卡片已删除');
    expect(html).not.toContain('这是摘要内容');
    expect(html).not.toContain('href="#/note/n1"');
  });

  it('本地找不到卡片也显示占位', () => {
    const html = renderToStaticMarkup(createElement(NoteEmbed, { noteId: 'gone', label: '标题', note: null }));
    expect(html).toContain('原卡片已删除');
  });

  it('空卡片显示空态文案；长正文按上限截断', () => {
    const empty = renderToStaticMarkup(createElement(NoteEmbed, { noteId: 'n1', label: '', note: makeNote({ content: '#标签' }) }));
    expect(empty).toContain('（空卡片）');
    const long = renderToStaticMarkup(
      createElement(NoteEmbed, { noteId: 'n1', label: '', note: makeNote({ content: 'a'.repeat(400) }) }),
    );
    expect(long).toContain(`${'a'.repeat(300)}…`);
    expect(long).not.toContain('a'.repeat(301));
  });
});
