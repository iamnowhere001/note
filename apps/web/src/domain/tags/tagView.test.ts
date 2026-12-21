import { describe, expect, it } from 'vitest';
import type { LocalNote } from '@note/sync';
import {
  DEFAULT_TAG_VIEW_PREFS,
  TAG_SORTS,
  filterNotesBySource,
  groupNotesBySort,
  normalizeTagViewPrefs,
  planAddTag,
  readTagViewPrefs,
  sortTagNotes,
  splitPinnedBySort,
  writeTagViewPrefs,
  type TagViewPrefs,
} from './tagView.ts';

function note(id: string, content: string, createdAt: number, over: Partial<LocalNote> = {}): LocalNote {
  return {
    id,
    content,
    createdAt,
    clientCreatedAt: createdAt,
    updatedAt: createdAt,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 1,
    neverSynced: false,
    ...over,
  };
}

function memStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

const day = (d: number, h = 10) => new Date(2026, 11, d, h, 0).getTime();
const NOW = new Date(2026, 11, 21, 12, 0).getTime();

const NOTES: LocalNote[] = [
  note('a', '最早 #项目/笔记', day(1), { updatedAt: day(10, 9) }),
  note('b', '中间 #项目', day(5), { updatedAt: day(12, 9) }),
  note('c', '最新 #项目/笔记/细节', day(8), { updatedAt: day(2, 9) }),
  note('d', '别的 #生活', day(9)),
  note('e', '已删除 #项目', day(11), { deletedAt: NOW }),
  note('p', '置顶 #项目', day(3), { pinned: true, updatedAt: day(15, 9) }),
];

describe('标签页排序与来源', () => {
  it('四种排序：创建时间与编辑时间各支持从新到旧/从旧到新', () => {
    const active = NOTES.filter((n) => n.deletedAt === null && !n.pinned);
    expect(TAG_SORTS).toHaveLength(4);
    expect(sortTagNotes(active, 'created-desc').map((n) => n.id)).toEqual(['d', 'c', 'b', 'a']);
    expect(sortTagNotes(active, 'created-asc').map((n) => n.id)).toEqual(['a', 'b', 'c', 'd']);
    // 编辑时间：a=12-10、b=12-12、c=12-02、d=12-09
    expect(sortTagNotes(active, 'updated-desc').map((n) => n.id)).toEqual(['b', 'a', 'd', 'c']);
    expect(sortTagNotes(active, 'updated-asc').map((n) => n.id)).toEqual(['c', 'd', 'a', 'b']);
    // 不修改入参
    expect(active.map((n) => n.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('置顶与时间线都遵循当前排序，已删除卡片被排除', () => {
    const { pinned, timeline } = splitPinnedBySort(NOTES, 'updated-desc');
    expect(pinned.map((n) => n.id)).toEqual(['p']);
    expect(timeline.map((n) => n.id)).toEqual(['b', 'a', 'd', 'c']);
    expect(splitPinnedBySort(NOTES, 'created-asc').timeline.map((n) => n.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('分组按对应时间戳：编辑时间排序按最后编辑日分组、保持连续', () => {
    const sorted = sortTagNotes(
      NOTES.filter((n) => n.deletedAt === null && !n.pinned),
      'updated-desc',
    );
    const groups = groupNotesBySort(sorted, NOW, 'updated-desc');
    expect(groups.map((g) => g.key)).toEqual(['2026-12-12', '2026-12-10', '2026-12-09', '2026-12-02']);
    expect(groups.map((g) => g.notes.map((n) => n.id))).toEqual([['b'], ['a'], ['d'], ['c']]);
    expect(groups[0]?.folio).toBeDefined();
  });

  it('笔记来源：全部含子标签，仅本标签只看自身，仅子标签排除自身', () => {
    expect(filterNotesBySource(NOTES, '项目', 'all').map((n) => n.id).sort()).toEqual(['a', 'b', 'c', 'p']);
    expect(filterNotesBySource(NOTES, '项目', 'self').map((n) => n.id).sort()).toEqual(['b', 'p']);
    expect(filterNotesBySource(NOTES, '项目', 'children').map((n) => n.id).sort()).toEqual(['a', 'c']);
    expect(filterNotesBySource(NOTES, '项目/笔记', 'all').map((n) => n.id).sort()).toEqual(['a', 'c']);
  });

  it('偏好规范化：非法值回退默认，按标签键独立持久化', () => {
    expect(normalizeTagViewPrefs(null)).toEqual(DEFAULT_TAG_VIEW_PREFS);
    expect(normalizeTagViewPrefs({ sort: 'bogus', source: 'bogus' })).toEqual(DEFAULT_TAG_VIEW_PREFS);
    expect(normalizeTagViewPrefs({ sort: 'updated-asc', source: 'children' })).toEqual({
      sort: 'updated-asc',
      source: 'children',
    });

    const storage = memStorage();
    expect(readTagViewPrefs('Project/Note', storage)).toEqual(DEFAULT_TAG_VIEW_PREFS);
    const next: TagViewPrefs = { sort: 'updated-desc', source: 'self' };
    writeTagViewPrefs('Project/Note', next, storage);
    writeTagViewPrefs('生活', { sort: 'created-asc', source: 'all' }, storage);
    expect(readTagViewPrefs('project/note', storage)).toEqual(next);
    expect(readTagViewPrefs('生活', storage)).toEqual({ sort: 'created-asc', source: 'all' });
  });

  it('存储损坏或不可用时安全回退默认偏好', () => {
    const broken = {
      getItem: () => '{oops',
      setItem: () => undefined,
    };
    expect(readTagViewPrefs('项目', broken)).toEqual(DEFAULT_TAG_VIEW_PREFS);
    expect(() => writeTagViewPrefs('项目', { sort: 'created-asc', source: 'all' }, broken)).not.toThrow();
    expect(readTagViewPrefs('项目', null)).toEqual(DEFAULT_TAG_VIEW_PREFS);
  });

  it('批量添加标签计划：跳过已带该标签或子标签的卡片，非法标签名不产生改动', () => {
    const plan = planAddTag(NOTES, '#项目');
    expect(plan.map((c) => c.id).sort()).toEqual(['d']);
    expect(plan[0]?.after.endsWith('#项目')).toBe(true);
    expect(planAddTag(NOTES, '新标签').every((c) => c.after.includes('#新标签'))).toBe(true);
    expect(planAddTag(NOTES, '')).toEqual([]);
    expect(planAddTag(NOTES, '   ')).toEqual([]);
  });
});
