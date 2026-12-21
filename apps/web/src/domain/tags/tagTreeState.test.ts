import { describe, expect, it } from 'vitest';
import type { TagNode } from '../notes/view.ts';
import {
  autoOpenKeys,
  expandActiveChain,
  isTagOpen,
  loadTagOverrides,
  parseTagOverrides,
  pinnedAncestorKeys,
  saveTagOverrides,
  serializeTagOverrides,
  setTagOpen,
} from './tagTreeState.ts';

function node(key: string, children: TagNode[] = [], pinned = false): TagNode {
  return {
    key,
    name: key,
    segment: key.split('/').at(-1) ?? key,
    selfCount: 1,
    totalCount: 1,
    pinned,
    icon: null,
    order: null,
    children,
  };
}

const NONE = new Set<string>();

describe('标签树展开状态', () => {
  it('默认顶层展开、深层折叠；搜索过滤时全部展开；激活父标签不强行展开子级', () => {
    const opts = { filtering: false, overrides: new Map<string, boolean>(), autoOpen: NONE };
    expect(isTagOpen('a', 0, opts)).toBe(true);
    expect(isTagOpen('a/b', 1, opts)).toBe(false);
    expect(isTagOpen('a/b', 1, { ...opts, filtering: true })).toBe(true);
    const active = { ...opts, autoOpen: autoOpenKeys('a', NONE) };
    expect(isTagOpen('a/b', 1, active)).toBe(false);
  });

  it('手动折叠优先于激活/置顶的自动展开：激活父标签与置顶祖先都能收起', () => {
    const pinned = pinnedAncestorKeys([node('p', [node('p/q', [node('p/q/r', [], true)])])]);
    const autoOpen = autoOpenKeys('a/b', pinned);
    const collapsed = setTagOpen(new Map(), 'a', false);
    const opts = { filtering: false, overrides: collapsed, autoOpen };
    expect(isTagOpen('a', 0, opts)).toBe(false);
    const opened = setTagOpen(collapsed, 'a/b', true);
    expect(isTagOpen('a/b', 1, { ...opts, overrides: opened })).toBe(true);
    const collapsedActive = setTagOpen(opened, 'a/b', false);
    expect(isTagOpen('a/b', 1, { ...opts, overrides: collapsedActive })).toBe(false);
    expect(isTagOpen('p', 0, opts)).toBe(true);
    const collapsedPinned = setTagOpen(collapsed, 'p/q', false);
    expect(isTagOpen('p/q', 1, { ...opts, overrides: collapsedPinned })).toBe(false);
  });

  it('置顶只自动展开祖先链，不强行展开置顶节点自身', () => {
    const pinned = pinnedAncestorKeys([node('p', [node('p/q', [node('p/q/r', [], true)])])]);
    expect([...pinned].sort()).toEqual(['p', 'p/q']);
    const autoOpen = autoOpenKeys(null, pinned);
    expect(isTagOpen('p/q/r', 2, { filtering: false, overrides: new Map(), autoOpen })).toBe(false);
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
