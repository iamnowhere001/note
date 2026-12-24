import { describe, expect, it } from 'vitest';
import { startStep } from './walk.ts';
import { buildWalkNote, walkNoteContent } from './walkNote.ts';

const NOTE = { id: 'note-1', content: '卡片笔记写作法：让笔记之间产生联系，而不是收集。' };

describe('漫步收步写卡', () => {
  it('导语 + 空行 + 原卡提及，提及标签 16 字截断', () => {
    const out = buildWalkNote(NOTE, '  从这一程写起： ');
    expect(out).toBe('从这一程写起：\n\n@[卡片笔记写作法：让笔记之间产生联…](note:note-1)');
  });

  it('空导语不生成卡片；长正文按 16 字截断', () => {
    expect(buildWalkNote(NOTE, '   ')).toBe('');
    expect(buildWalkNote({ id: 'n2', content: '很长的正文'.repeat(6) }, '一问')).toBe(
      '一问\n\n@[很长的正文很长的正文很长的正文很…](note:n2)',
    );
  });

  it('收步写卡内容：write 用固定导语；ask 取沿途一问首条提示；不在池中返回空', () => {
    const pool = new Map([['note-1', { ...NOTE, createdAt: 1000 }]]);
    const trail = [startStep('note-1')];
    expect(walkNoteContent(trail, pool, 1000 + 86400000, 'write', '从这一程写起：', '兜底')).toBe(
      '从这一程写起：\n\n@[卡片笔记写作法：让笔记之间产生联…](note:note-1)',
    );
    const ask = walkNoteContent(trail, pool, 1000 + 86400000, 'ask', '从这一程写起：', '兜底一问');
    expect(ask.endsWith('](note:note-1)')).toBe(true);
    expect(ask).toContain('\n\n');
    expect(walkNoteContent([startStep('missing')], pool, 1000, 'write', 'x', 'y')).toBe('');
  });
});
