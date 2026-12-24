import { describe, expect, it } from 'vitest';
import { LocalStorageNoteStore } from '../../store/store.ts';
import {
  docsHomeCollapsedKey,
  docsSortKeyOf,
  readDocsHomeCollapsed,
  readDocsPinnedCollapsed,
  readDocsSortKey,
  readDocsTreeState,
  writeDocsHomeCollapsed,
  writeDocsPinnedCollapsed,
  writeDocsSortKey,
  writeDocsTreeState,
} from './prefs.ts';

function fresh(): LocalStorageNoteStore {
  return new LocalStorageNoteStore(`note.test.${Math.random()}`);
}

describe('文档本机偏好（local_meta）', () => {
  it('每库排序偏好默认手动，可切换并独立存储', () => {
    const store = fresh();
    expect(readDocsSortKey(store, 'kb1')).toBe('manual');
    writeDocsSortKey(store, 'kb1', 'title');
    writeDocsSortKey(store, 'kb2', 'updated');
    expect(store.getLocalMeta(docsSortKeyOf('kb1'))).toBe('title');
    expect(readDocsSortKey(store, 'kb1')).toBe('title');
    expect(readDocsSortKey(store, 'kb2')).toBe('updated');
    store.putLocalMeta(docsSortKeyOf('kb1'), 'bogus');
    expect(readDocsSortKey(store, 'kb1')).toBe('manual');
  });

  it('树展开集合与滚动位置按知识库记忆；损坏 JSON 回落空状态', () => {
    const store = fresh();
    writeDocsTreeState(store, 'kb1', { expanded: ['a', 'b'], scrollTop: 120 });
    expect(readDocsTreeState(store, 'kb1')).toEqual({ expanded: ['a', 'b'], scrollTop: 120 });
    writeDocsTreeState(store, 'kb1', { expanded: ['a'], scrollTop: -5 });
    expect(readDocsTreeState(store, 'kb1')).toEqual({ expanded: ['a'] });
    store.putLocalMeta('docs_tree_state:kb2', '{bad json');
    expect(readDocsTreeState(store, 'kb2')).toEqual({ expanded: [] });
  });

  it('总览常用区折叠默认展开；知识库首页目录折叠按库隔离、去重且损坏回落空', () => {
    const store = fresh();
    expect(readDocsPinnedCollapsed(store)).toBe(false);
    writeDocsPinnedCollapsed(store, true);
    expect(readDocsPinnedCollapsed(store)).toBe(true);
    writeDocsPinnedCollapsed(store, false);
    expect(readDocsPinnedCollapsed(store)).toBe(false);

    expect(readDocsHomeCollapsed(store, 'kb1')).toEqual([]);
    writeDocsHomeCollapsed(store, 'kb1', ['a', 'b', 'a']);
    writeDocsHomeCollapsed(store, 'kb2', ['c']);
    expect(store.getLocalMeta(docsHomeCollapsedKey('kb1'))).toBe('["a","b"]');
    expect(readDocsHomeCollapsed(store, 'kb1')).toEqual(['a', 'b']);
    expect(readDocsHomeCollapsed(store, 'kb2')).toEqual(['c']);
    store.putLocalMeta('docs_home_collapsed:kb3', '{"not":"array"}');
    expect(readDocsHomeCollapsed(store, 'kb3')).toEqual([]);
    store.putLocalMeta('docs_home_collapsed:kb4', '["x", 3, null]');
    expect(readDocsHomeCollapsed(store, 'kb4')).toEqual(['x']);
  });
});