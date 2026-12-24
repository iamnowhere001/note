import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildPinyinTable,
  derivePinyinEntry,
  hasPinyinQuery,
  loadPinyinTable,
  pinyinMatchesEntry,
  searchWithPinyin,
} from './pinyin.ts';
import type { NoteView } from '../notes/view.ts';

const data = JSON.parse(readFileSync(join(import.meta.dirname, '../../../public/pinyin.json'), 'utf8')) as Record<string, string>;
const table = buildPinyinTable(data);

function note(id: string, content: string, createdAt: number, extra: Partial<NoteView> = {}): NoteView {
  return {
    id,
    content,
    createdAt,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    ...extra,
  };
}

describe('拼音与首字母本地搜索', () => {
  it('真实拼音表覆盖常见字，能派生全拼与首字母（含多音字）', () => {
    expect(table.get('睡')).toContain('shui');
    expect(table.get('觉')).toEqual(expect.arrayContaining(['jue', 'jiao']));
    const entry = derivePinyinEntry(note('a', '今晚早点睡觉 #健康', 1), table);
    expect(entry.initials).toContain('sj');
    expect(pinyinMatchesEntry(entry, 'shuijiao')).toBe(true);
    expect(pinyinMatchesEntry(entry, 'ShuiJiao')).toBe(true);
    expect(pinyinMatchesEntry(entry, 'shuij')).toBe(true);
    expect(pinyinMatchesEntry(entry, 'sj')).toBe(true);
    expect(pinyinMatchesEntry(entry, 'sleep')).toBe(false);
  });

  it('识别可走拼音的查询词（仅长度 ≥ 2 的纯字母）', () => {
    expect(hasPinyinQuery('shuijiao')).toBe(true);
    expect(hasPinyinQuery('sj #健康')).toBe(true);
    expect(hasPinyinQuery('睡觉')).toBe(false);
    expect(hasPinyinQuery('a')).toBe(false);
    expect(hasPinyinQuery('has:image')).toBe(false);
  });

  it('全拼与首字母命中中文笔记，排除已删除并保持过滤条件', () => {
    const notes = [
      note('a', '今晚早点睡觉 #健康', 100),
      note('b', '读书笔记 #读书', 200),
      note('c', '睡觉', 300, { deletedAt: 500 }),
      note('d', '睡觉 #健康', 400, { attachmentIds: ['x'], pinned: true }),
    ];
    expect(searchWithPinyin(notes, [], 'shuijiao', table).map((h) => h.note.id)).toEqual(['d', 'a']);
    expect(searchWithPinyin(notes, [], 'sj', table).map((h) => h.note.id)).toEqual(['d', 'a']);
    expect(searchWithPinyin(notes, [], '#读书 shuijiao', table)).toEqual([]);
    expect(searchWithPinyin(notes, [], '#健康 has:image shui', table).map((h) => h.note.id)).toEqual(['d']);
    expect(searchWithPinyin(notes, [], 'is:pinned sj', table).map((h) => h.note.id)).toEqual(['d']);
  });

  it('与直接搜索合并时不重复，且保留直接命中分数', () => {
    const notes = [note('a', '睡觉 睡觉', 100), note('b', '早睡', 200)];
    const direct = [{ note: notes[0]!, score: 5 }];
    const merged = searchWithPinyin(notes, direct, 'shui', table);
    expect(merged.filter((h) => h.note.id === 'a')).toHaveLength(1);
    expect(merged.find((h) => h.note.id === 'a')?.score).toBe(5);
    expect(merged.map((h) => h.note.id)).toContain('b');
  });

  it('大小写查询与同对象正文变化：派生索引缓存可命中且可失效', () => {
    const a = note('a', '今晚早点睡觉', 100);
    const b = note('b', '读书笔记', 200);
    const first = [a, b];
    expect(searchWithPinyin(first, [], 'ShuiJiao', table).map((h) => h.note.id)).toEqual(['a']);
    expect(searchWithPinyin(first, [], 'shuijiao', table).map((h) => h.note.id)).toEqual(['a']);
    const a2 = note('a', '读书笔记', 100);
    const second = [a2, b];
    expect(searchWithPinyin(second, [], 'shuijiao', table)).toEqual([]);
    (a2 as { content: string }).content = '睡觉';
    expect(searchWithPinyin([a2, b], [], 'shuijiao', table).map((h) => h.note.id)).toEqual(['a']);
  });

  it('拼音表加载失败时返回 null 而不抛错', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => Promise.reject(new Error('offline'))) as typeof fetch;
    try {
      await expect(loadPinyinTable()).resolves.toBeNull();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
