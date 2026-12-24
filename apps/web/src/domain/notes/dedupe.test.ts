import { MAX_ATTACHMENTS } from '@note/core';
import { describe, expect, it } from 'vitest';
import { DEDUPE_PREVIEW_LIMIT, dedupeKey, planDedupe, summarizeDedupe, type DedupeNote } from './dedupe.ts';

const BASE = new Date(2024, 5, 24, 21, 11, 0).getTime();

function note(id: string, overrides: Partial<DedupeNote> = {}): DedupeNote {
  return {
    id,
    content: '同一段正文',
    createdAt: BASE,
    updatedAt: BASE,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    unlockAt: null,
    serverRev: 0,
    neverSynced: true,
    ...overrides,
  };
}

describe('笔记去重计划', () => {
  it('创建时间与正文相同的普通笔记归为一组，保留一条、其余列入待清理', () => {
    const plan = planDedupe([
      note('b', { serverRev: 3, neverSynced: false }),
      note('a'),
      note('c', { content: '另一条', createdAt: BASE + 60_000 }),
    ]);
    expect(plan.scannedCount).toBe(3);
    expect(plan.groupCount).toBe(1);
    expect(plan.duplicateCount).toBe(1);
    const group = plan.groups[0]!;
    expect(group.keeperId).toBe('b');
    expect(group.duplicateIds).toEqual(['a']);
    expect(group.count).toBe(2);
    expect(group.content).toBe('同一段正文');
  });

  it('正文相同但创建时间不同不合并，避免把不同时间写下的同句误判为重复', () => {
    const plan = planDedupe([
      note('a', { createdAt: BASE }),
      note('b', { createdAt: BASE + 1 }),
      note('c', { createdAt: BASE + 1000 }),
    ]);
    expect(plan.groupCount).toBe(0);
    expect(plan.duplicateCount).toBe(0);
    expect(summarizeDedupe(plan).groups).toEqual([]);
  });

  it('换行风格与首尾空白差异视为同一正文；空正文不参与去重', () => {
    expect(dedupeKey(BASE, ' a\r\nb ')).toBe(dedupeKey(BASE, 'a\nb'));
    const plan = planDedupe([
      note('a', { content: '第一行\r\n第二行' }),
      note('b', { content: '  第一行\n第二行  ' }),
      note('c', { content: '   ' }),
      note('d', { content: '\n' }),
    ]);
    expect(plan.scannedCount).toBe(2);
    expect(plan.groups).toHaveLength(1);
    expect(plan.groups[0]!.keeperId).toBe('a');
    expect(plan.groups[0]!.duplicateIds).toEqual(['b']);
  });

  it('回收站、冲突副本与时间胶囊不参与去重', () => {
    const plan = planDedupe([
      note('a'),
      note('b', { deletedAt: BASE + 1 }),
      note('c', { conflictOf: 'a' }),
      note('d', { unlockAt: BASE + 86_400_000 }),
      note('e', { unlockAt: BASE - 1 }),
    ]);
    expect(plan.scannedCount).toBe(1);
    expect(plan.groupCount).toBe(0);
  });

  it('保留笔记优先已同步，其次置顶、附件多、最近更新；置顶取或、附件取并集且不超过上限', () => {
    const many = Array.from({ length: MAX_ATTACHMENTS }, (_, i) => `img-${i}`);
    const plan = planDedupe([
      note('unsynced', { pinned: true, attachmentIds: ['u1'] }),
      note('synced', { serverRev: 2, neverSynced: false, attachmentIds: ['s1'], updatedAt: BASE + 10 }),
      note('rich', { serverRev: 2, neverSynced: false, pinned: true, attachmentIds: many, updatedAt: BASE + 20 }),
      note('tie-b', { serverRev: 2, neverSynced: false, attachmentIds: many, pinned: true, updatedAt: BASE + 30 }),
    ]);
    const group = plan.groups[0]!;
    expect(group.keeperId).toBe('tie-b');
    expect(group.duplicateIds).toEqual(['rich', 'synced', 'unsynced']);
    expect(group.pinned).toBe(true);
    // tie-b 已有 9 条附件，并集不会超出上限，也不会被后来的附件顶掉
    expect(group.attachmentIds).toEqual(many);
    expect(group.attachmentIds.length).toBeLessThanOrEqual(MAX_ATTACHMENTS);

    const merged = planDedupe([
      note('keeper', { serverRev: 1, neverSynced: false, attachmentIds: ['a'] }),
      note('other', { attachmentIds: ['b', 'a', 'c'] }),
    ]).groups[0]!;
    expect(merged.attachmentIds).toEqual(['a', 'b', 'c']);
  });

  it('预览按创建时间倒序，最多返回固定组数，但清理数量统计全部重复', () => {
    const notes: DedupeNote[] = [];
    for (let i = 0; i < DEDUPE_PREVIEW_LIMIT + 2; i += 1) {
      notes.push(note(`k${i}`, { content: `重复内容 ${i}`, createdAt: BASE + i * 1000 }));
      notes.push(note(`d${i}`, { content: `重复内容 ${i}`, createdAt: BASE + i * 1000 }));
    }
    const plan = planDedupe(notes);
    expect(plan.groupCount).toBe(DEDUPE_PREVIEW_LIMIT + 2);
    expect(plan.duplicateCount).toBe(DEDUPE_PREVIEW_LIMIT + 2);
    const scan = summarizeDedupe(plan);
    expect(scan.groups).toHaveLength(DEDUPE_PREVIEW_LIMIT);
    expect(scan.groups[0]!.content).toBe(`重复内容 ${DEDUPE_PREVIEW_LIMIT + 1}`);
    expect(scan.groups[0]!.count).toBe(2);
    expect(scan.scannedCount).toBe(notes.length);
  });
});
