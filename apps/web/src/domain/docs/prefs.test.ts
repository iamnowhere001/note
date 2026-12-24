import { describe, expect, it } from 'vitest';
import { LocalStorageNoteStore } from '../../store/store.ts';
import {
  docsSortKeyOf,
  readDocsSortKey,
  readDocsTreeState,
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
});