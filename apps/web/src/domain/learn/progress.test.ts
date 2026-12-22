import { describe, expect, it } from 'vitest';
import {
  normalizeLearnProgress,
  readLearnProgress,
  readLessonDraft,
  saveLearnProgress,
  saveLessonDraft,
  setLearnFlag,
  toggleLearnFlag,
  type LearnProgressStorage,
} from './progress.ts';

function memoryStorage(initial: Record<string, string> = {}): LearnProgressStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('学习进度（已读 / 已练）', () => {
  it('切换标记：未标记变已标记，再切一次取消，不修改原对象', () => {
    const empty = { read: [], practiced: [] };
    const read = toggleLearnFlag(empty, 'read', 'schema');
    expect(read).toEqual({ read: ['schema'], practiced: [] });
    expect(empty.read).toEqual([]);
    const undone = toggleLearnFlag(read, 'read', 'schema');
    expect(undone).toEqual({ read: [], practiced: [] });
    const practiced = toggleLearnFlag(empty, 'practiced', 'icap');
    expect(practiced).toEqual({ read: [], practiced: ['icap'] });
    expect(read.read).toEqual(['schema']);
  });

  it('设置标记是幂等的：重复标记不会产生重复 id', () => {
    const once = setLearnFlag({ read: [], practiced: [] }, 'read', 'tacit', true);
    const twice = setLearnFlag(once, 'read', 'tacit', true);
    expect(twice).toBe(once);
    expect(setLearnFlag(once, 'read', 'tacit', false)).toEqual({ read: [], practiced: [] });
    expect(setLearnFlag(once, 'read', 'missing', false)).toBe(once);
  });

  it('归一化：过滤非字符串、空串、超长与重复项', () => {
    expect(normalizeLearnProgress({ read: ['schema', 'schema', '', 42, 'x'.repeat(81)], practiced: ['icap', null] })).toEqual({
      read: ['schema'],
      practiced: ['icap'],
    });
    expect(normalizeLearnProgress(null)).toEqual({ read: [], practiced: [] });
    expect(normalizeLearnProgress('bad')).toEqual({ read: [], practiced: [] });
  });

  it('保存与读取往返；损坏数据或存储缺失时回落到空进度', () => {
    const storage = memoryStorage();
    const progress = { read: ['schema', 'tacit'], practiced: ['icap'] };
    saveLearnProgress(progress, storage);
    expect(readLearnProgress(storage)).toEqual(progress);
    expect(readLearnProgress(memoryStorage({ 'note.learn.progress': '{oops' }))).toEqual({ read: [], practiced: [] });
    expect(readLearnProgress(null)).toEqual({ read: [], practiced: [] });
  });

  it('讲义写卡片草稿：按讲次隔离暂存，清空即删除，存储缺失时返回空串', () => {
    const storage = memoryStorage();
    expect(readLessonDraft('icap', storage)).toBe('');
    saveLessonDraft('icap', '用自己的话讲一遍', storage);
    saveLessonDraft('load', '少折腾工具', storage);
    expect(readLessonDraft('icap', storage)).toBe('用自己的话讲一遍');
    expect(readLessonDraft('load', storage)).toBe('少折腾工具');
    expect(readLessonDraft('schema', storage)).toBe('');
    saveLessonDraft('icap', '', storage);
    expect(readLessonDraft('icap', storage)).toBe('');
    expect(storage.data.has('note.learn.draft.icap')).toBe(false);
    expect(readLessonDraft('load', storage)).toBe('少折腾工具');
    expect(readLessonDraft('icap', null)).toBe('');
  });
});
