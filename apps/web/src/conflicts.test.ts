import { describe, expect, it } from 'vitest';
import {
  compareConflictLines,
  countConflicts,
  listConflicts,
  planConflictResolution,
  unionMergeContent,
} from './conflicts.ts';
import type { NoteView } from './view.ts';

function note(id: string, over: Partial<NoteView> = {}): NoteView {
  return {
    id,
    content: '',
    createdAt: 1000,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    ...over,
  };
}

describe('冲突对配对', () => {
  it('只列出原卡片与冲突副本都未删除的配对，按副本时间倒序', () => {
    const notes = [
      note('a', { content: '远端 A' }),
      note('a-copy', { content: '本地 A', conflictOf: 'a', createdAt: 2000 }),
      note('b', { content: '远端 B' }),
      note('b-copy', { content: '本地 B', conflictOf: 'b', createdAt: 3000, updatedAt: 5000 }),
      note('c', { content: '已删原卡片', deletedAt: 10 }),
      note('c-copy', { content: '孤立副本', conflictOf: 'c', createdAt: 4000 }),
      note('d', { content: '远端 D' }),
      note('d-copy', { content: '已删副本', conflictOf: 'd', deletedAt: 20, createdAt: 6000 }),
      note('orphan', { content: '无原卡片', conflictOf: 'missing', createdAt: 7000 }),
      note('normal', { content: '普通卡片' }),
    ];
    const pairs = listConflicts(notes);
    expect(pairs.map((p) => [p.original.id, p.copy.id])).toEqual([
      ['b', 'b-copy'],
      ['a', 'a-copy'],
    ]);
    expect(countConflicts(notes)).toBe(2);
    expect(listConflicts([note('x')])).toEqual([]);
  });
});

describe('并排对比与合并预填', () => {
  it('按行标出只在一侧出现的非空行，两侧都有的行不高亮', () => {
    const diff = compareConflictLines('共同\n左侧改', '共同\n右侧改');
    expect(diff.left).toEqual([
      { text: '共同', changed: false },
      { text: '左侧改', changed: true },
    ]);
    expect(diff.right).toEqual([
      { text: '共同', changed: false },
      { text: '右侧改', changed: true },
    ]);
    // 空行不标记差异，CRLF 归一
    expect(compareConflictLines('', 'a\r\n')).toEqual({
      left: [{ text: '', changed: false }],
      right: [
        { text: 'a', changed: true },
        { text: '', changed: false },
      ],
    });
  });

  it('合并预填保留左侧内容并追加右侧独有行（去重、忽略空行与行尾空白）', () => {
    expect(unionMergeContent('第一行\n第二行', '第二行\n第三行')).toBe('第一行\n第二行\n第三行');
    expect(unionMergeContent('左侧', '右侧')).toBe('左侧\n右侧');
    expect(unionMergeContent('第一行\r\n第二行  ', '第二行\n第一行\n')).toBe('第一行\n第二行');
    expect(unionMergeContent('', '仅有右侧\n\n仅有右侧')).toBe('仅有右侧');
    expect(unionMergeContent('仅左侧', '')).toBe('仅左侧');
  });
});

describe('解决方案计划', () => {
  const original = note('a', { content: '远端内容', attachmentIds: ['11111111-1111-7111-8111-111111111111'] });
  const copy = note('a-copy', { content: '本地内容', conflictOf: 'a', attachmentIds: ['22222222-2222-7222-8222-222222222222'] });

  it('选左保留当前卡片不改正文，只删除副本', () => {
    expect(planConflictResolution(original, copy, 'left')).toEqual({ ok: true, patch: {}, copyId: 'a-copy' });
  });

  it('选右把副本正文与附件写回当前卡片并删除副本', () => {
    const plan = planConflictResolution(original, copy, 'right');
    expect(plan).toEqual({
      ok: true,
      patch: { content: '本地内容', attachmentIds: ['22222222-2222-7222-8222-222222222222'] },
      copyId: 'a-copy',
    });
  });

  it('合并保存为新版本：正文取编辑后的内容（去首尾空白），附件取并集', () => {
    const plan = planConflictResolution(original, copy, 'merge', '  合并后的正文 \n');
    expect(plan).toEqual({
      ok: true,
      patch: {
        content: '合并后的正文',
        attachmentIds: ['11111111-1111-7111-8111-111111111111', '22222222-2222-7222-8222-222222222222'],
      },
      copyId: 'a-copy',
    });
    // 不改动输入
    expect(original.content).toBe('远端内容');
    expect(copy.content).toBe('本地内容');
  });

  it('合并内容为空或超长返回错误', () => {
    expect(planConflictResolution(original, copy, 'merge', '   ')).toEqual({ ok: false, reason: 'empty' });
    const long = '长'.repeat(10001);
    expect(planConflictResolution(original, copy, 'merge', long)).toEqual({ ok: false, reason: 'too-long' });
  });

  it('合并附件超过 9 张时退回当前卡片附件，不产出超限列表', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `00000000-0000-7000-8000-${String(i).padStart(12, '0')}`);
    const manyOriginal = note('x', { content: '左', attachmentIds: ids(5) });
    const manyCopy = note('x-copy', { content: '右', conflictOf: 'x', attachmentIds: ids(5).map((_, i) => `00000000-0000-7000-9000-${String(i).padStart(12, '0')}`) });
    const plan = planConflictResolution(manyOriginal, manyCopy, 'merge', '合并');
    expect(plan.ok).toBe(true);
    if (plan.ok) expect(plan.patch.attachmentIds).toHaveLength(5);
  });
});
