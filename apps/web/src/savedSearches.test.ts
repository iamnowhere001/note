import { describe, expect, it } from 'vitest';
import {
  MAX_SAVED_SEARCHES,
  SAVED_SEARCHES_SETTING_KEY,
  addSavedSearch,
  readSavedSearches,
  removeSavedSearch,
  renameSavedSearch,
  validateTopicName,
  validateTopicQuery,
  writeSavedSearches,
  type SavedSearch,
} from './savedSearches.ts';

function topic(id: string, query = `词 ${id}`, name = `主题 ${id}`): SavedSearch {
  return { id, name, query, createdAt: 100 };
}

describe('保存的搜索（主题）存储与校验', () => {
  it('读取时忽略损坏、重复与超限条目', () => {
    expect(readSavedSearches(null)).toEqual([]);
    expect(readSavedSearches({ [SAVED_SEARCHES_SETTING_KEY]: 'bad' })).toEqual([]);
    const raw = {
      [SAVED_SEARCHES_SETTING_KEY]: [
        null,
        { id: '', name: '无 id', query: '睡眠' },
        { id: 'a', name: '   ', query: '睡眠' },
        { id: 'b', name: '失效查询', query: 'after:2026-99-99' },
        { id: 'c', name: ' 睡眠 复盘 ', query: '  睡眠   has:image ', createdAt: 42 },
        { id: 'c', name: '重复 id', query: '#生活' },
        { id: 'd', name: '重复查询', query: '睡眠 has:image' },
        ...Array.from({ length: 30 }, (_, i) => ({ id: `x${i}`, name: `额外 ${i}`, query: `额外词${i}` })),
      ],
    };
    const list = readSavedSearches(raw);
    expect(list).toHaveLength(MAX_SAVED_SEARCHES);
    expect(list[0]).toEqual({ id: 'c', name: '睡眠 复盘', query: '睡眠 has:image', createdAt: 42 });
    expect(list.slice(1).some((t) => t.id === 'd')).toBe(false);
  });

  it('写回保留其它设置键，空列表删除 savedSearches 键', () => {
    const value = { tagMeta: { 睡眠: { pinned: true } }, [SAVED_SEARCHES_SETTING_KEY]: [topic('old')] };
    const next = writeSavedSearches(value, [{ ...topic('n1'), name: '  睡前  思绪 ', query: '  睡眠  ' }]);
    expect(next.tagMeta).toEqual({ 睡眠: { pinned: true } });
    expect(next[SAVED_SEARCHES_SETTING_KEY]).toEqual([
      { id: 'n1', name: '睡前 思绪', query: '睡眠', createdAt: 100 },
    ]);
    const empty = writeSavedSearches(next, []);
    expect(empty).toEqual({ tagMeta: { 睡眠: { pinned: true } } });
    expect(SAVED_SEARCHES_SETTING_KEY in empty).toBe(false);
  });

  it('名称与查询校验：去空白压缩、空值与超长被拒绝、查询需至少一个条件', () => {
    expect(validateTopicName('  睡前   思绪 ')).toEqual({ name: '睡前 思绪' });
    expect(validateTopicName('   ')).toEqual({ error: 'empty-name' });
    expect(validateTopicName('字'.repeat(25))).toEqual({ error: 'name-too-long' });
    expect(validateTopicName('字'.repeat(24))).toEqual({ name: '字'.repeat(24) });
    expect(validateTopicQuery('  #睡眠   has:image ')).toEqual({ query: '#睡眠 has:image' });
    expect(validateTopicQuery('')).toEqual({ error: 'empty-query' });
    expect(validateTopicQuery('after:2026-99-99')).toEqual({ error: 'empty-query' });
    expect(validateTopicQuery('a'.repeat(121))).toEqual({ error: 'query-too-long' });
    expect(validateTopicQuery('is:pinned')).toEqual({ query: 'is:pinned' });
    expect(validateTopicQuery('before:2026-01-01')).toEqual({ query: 'before:2026-01-01' });
  });

  it('新增主题校验重复查询与数量上限，失败不改变列表', () => {
    const base = [topic('t1', '睡眠', '睡眠')];
    expect(addSavedSearch(base, { id: 't2', name: '  ', query: '睡眠', createdAt: 1 })).toEqual({
      ok: false,
      error: 'empty-name',
    });
    expect(addSavedSearch(base, { id: 't2', name: '空查询', query: 'after:bad', createdAt: 1 })).toEqual({
      ok: false,
      error: 'empty-query',
    });
    expect(addSavedSearch(base, { id: 't2', name: '重复', query: '  睡眠  ', createdAt: 1 })).toEqual({
      ok: false,
      error: 'duplicate',
    });
    const added = addSavedSearch(base, { id: 't2', name: ' 图片 ', query: ' has:image ', createdAt: 9 });
    expect(added).toEqual({
      ok: true,
      list: [base[0], { id: 't2', name: '图片', query: 'has:image', createdAt: 9 }],
      item: { id: 't2', name: '图片', query: 'has:image', createdAt: 9 },
    });
    const full = Array.from({ length: MAX_SAVED_SEARCHES }, (_, i) => topic(`f${i}`));
    expect(addSavedSearch(full, { id: 'more', name: '超限', query: '新词', createdAt: 1 })).toEqual({
      ok: false,
      error: 'limit',
    });
  });

  it('重命名保持顺序与查询不变，拒绝空名与不存在的 id', () => {
    const list = [topic('a', '睡眠', '睡眠'), topic('b', '生活', '生活')];
    expect(renameSavedSearch(list, 'a', '   ')).toEqual({ ok: false, error: 'empty-name' });
    expect(renameSavedSearch(list, 'missing', '新名')).toEqual({ ok: false, error: 'not-found' });
    const res = renameSavedSearch(list, 'b', ' 日常  记录 ');
    expect(res).toEqual({
      ok: true,
      list: [topic('a', '睡眠', '睡眠'), { ...topic('b', '生活', ' 日常  记录 '), name: '日常 记录' }],
    });
    const same = renameSavedSearch(list, 'a', '睡眠');
    expect(same.ok).toBe(true);
    if (same.ok) expect(same.list).toEqual(list);
  });

  it('删除返回移除项，未知 id 报错', () => {
    const list = [topic('a', '睡眠', '睡眠'), topic('b', '生活', '生活')];
    expect(removeSavedSearch(list, 'x')).toEqual({ ok: false, error: 'not-found' });
    const res = removeSavedSearch(list, 'a');
    expect(res).toEqual({ ok: true, list: [list[1]], removed: list[0] });
  });
});
