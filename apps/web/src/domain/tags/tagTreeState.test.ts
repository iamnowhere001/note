import { describe, expect, it } from 'vitest';
import {
  autoOpenKeys,
  expandActiveChain,
  isTagOpen,
  loadAllGroupOpen,
  loadPinnedGroupOpen,
  loadTagOverrides,
  parseTagOverrides,
  saveAllGroupOpen,
  savePinnedGroupOpen,
  saveTagOverrides,
  serializeTagOverrides,
  setTagOpen,
} from './tagTreeState.ts';

const NONE = new Set<string>();

describe('标签树展开状态', () => {
  it('默认顶层展开、深层折叠；搜索过滤时全部展开；激活父标签不强行展开子级', () => {
    const opts = { filtering: false, overrides: new Map<string, boolean>(), autoOpen: NONE };
    expect(isTagOpen('a', 0, opts)).toBe(true);
    expect(isTagOpen('a/b', 1, opts)).toBe(false);
    expect(isTagOpen('a/b', 1, { ...opts, filtering: true })).toBe(true);
    const active = { ...opts, autoOpen: autoOpenKeys('a') };
    expect(isTagOpen('a/b', 1, active)).toBe(false);
  });

  it('手动折叠优先于激活的自动展开：激活祖先可收起，其他节点保持默认', () => {
    const autoOpen = autoOpenKeys('a/b');
    const collapsed = setTagOpen(new Map(), 'a', false);
    const opts = { filtering: false, overrides: collapsed, autoOpen };
    expect(isTagOpen('a', 0, opts)).toBe(false);
    const opened = setTagOpen(collapsed, 'a/b', true);
    expect(isTagOpen('a/b', 1, { ...opts, overrides: opened })).toBe(true);
    const collapsedActive = setTagOpen(opened, 'a/b', false);
    expect(isTagOpen('a/b', 1, { ...opts, overrides: collapsedActive })).toBe(false);
  });

  it('「全部标签」分组折叠状态默认展开，可持久化开/关；存储异常不抛出', () => {
    expect(loadAllGroupOpen(null)).toBe(true);
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    expect(loadAllGroupOpen(storage)).toBe(true);
    saveAllGroupOpen(false, storage);
    expect(loadAllGroupOpen(storage)).toBe(false);
    saveAllGroupOpen(true, storage);
    expect(loadAllGroupOpen(storage)).toBe(true);
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadAllGroupOpen(broken)).toBe(true);
    expect(() => saveAllGroupOpen(false, broken)).not.toThrow();
  });

  it('「置顶标签」分组折叠状态与「全部标签」各自独立记忆，默认展开、存储异常不抛出', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    expect(loadPinnedGroupOpen(null)).toBe(true);
    expect(loadPinnedGroupOpen(storage)).toBe(true);
    savePinnedGroupOpen(false, storage);
    expect(loadPinnedGroupOpen(storage)).toBe(false);
    expect(loadAllGroupOpen(storage)).toBe(true);
    saveAllGroupOpen(false, storage);
    savePinnedGroupOpen(true, storage);
    expect(loadPinnedGroupOpen(storage)).toBe(true);
    expect(loadAllGroupOpen(storage)).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadPinnedGroupOpen(broken)).toBe(true);
    expect(() => savePinnedGroupOpen(false, broken)).not.toThrow();
  });

  it('激活链变化时重新展开祖先链（不含激活节点自身），已展开时复用原引用', () => {
    const start = new Map<string, boolean>([['a', false]]);
    const expanded = expandActiveChain(start, 'a/b/c');
    expect([...expanded.keys()].sort()).toEqual(['a', 'a/b']);
    expect(expanded.get('a')).toBe(true);
    expect(expandActiveChain(expanded, 'a/b/c')).toBe(expanded);
    expect(expandActiveChain(start, null)).toBe(start);
  });

  it('覆盖集合可持久化：往返一致，损坏内容与非法条目被忽略，存储异常不抛出', () => {
    const map = new Map<string, boolean>([
      ['a', true],
      ['b', false],
    ]);
    expect([...parseTagOverrides(serializeTagOverrides(map))]).toEqual([...map]);
    expect(parseTagOverrides(null).size).toBe(0);
    expect(parseTagOverrides('not json').size).toBe(0);
    expect([...parseTagOverrides('{"a":true}')].length).toBe(0);
    expect([...parseTagOverrides('[["a",true],["b",1],[2,false]]')]).toEqual([['a', true]]);

    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    saveTagOverrides(map, storage);
    expect([...loadTagOverrides(storage)]).toEqual([...map]);
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadTagOverrides(broken).size).toBe(0);
    expect(() => saveTagOverrides(map, broken)).not.toThrow();
    expect(loadTagOverrides(null).size).toBe(0);
  });
});
