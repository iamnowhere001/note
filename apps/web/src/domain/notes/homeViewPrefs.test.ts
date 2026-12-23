import { describe, expect, it } from 'vitest';
import {
  HOME_VIEW_PREFS_KEY,
  normalizeHomeViewPrefs,
  readHomeViewPrefs,
  writeHomeViewPrefs,
} from './homeViewPrefs.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    dump: () => Object.fromEntries(map),
  };
}

describe('全部笔记视图偏好（排序方式）', () => {
  it('默认排序为创建时间从新到旧', () => {
    expect(readHomeViewPrefs(memoryStorage())).toEqual({ sort: 'created-desc' });
    expect(readHomeViewPrefs(null)).toEqual({ sort: 'created-desc' });
  });

  it('非法或损坏的存储值回退默认', () => {
    expect(readHomeViewPrefs(memoryStorage({ [HOME_VIEW_PREFS_KEY]: '{oops' }))).toEqual({ sort: 'created-desc' });
    expect(normalizeHomeViewPrefs({ sort: 'nope' })).toEqual({ sort: 'created-desc' });
    expect(normalizeHomeViewPrefs('x')).toEqual({ sort: 'created-desc' });
  });

  it('写入后可读回编辑时间从旧到新', () => {
    const store = memoryStorage();
    writeHomeViewPrefs({ sort: 'updated-asc' }, store);
    expect(readHomeViewPrefs(store)).toEqual({ sort: 'updated-asc' });
    expect(store.getItem(HOME_VIEW_PREFS_KEY)).toContain('updated-asc');
  });
});