import { describe, expect, it } from 'vitest';
import { LocalStorageNoteStore } from '../../store/store.ts';
import { createDoc, createKb } from './localActions.ts';
import { siblingsOf } from './tree.ts';
import { applyMove, applyOrderPatches, applyPin, applyRename, applyReorder, precheckMove, revertStructUndo } from './treeActions.ts';

let seq = 0;
const newId = () => `id-${(seq += 1).toString().padStart(4, '0')}`;

function setup() {
  seq = 0;
  const store = new LocalStorageNoteStore(`note.test.${Math.random()}`);
  const kb = createKb(store, { title: '库' }, { now: () => 1, newId });
  const kb2 = createKb(store, { title: '库2' }, { now: () => 1, newId });
  const a = createDoc(store, { kbId: kb.id, title: 'A' }, { now: () => 2, newId });
  const b = createDoc(store, { kbId: kb.id, title: 'B' }, { now: () => 3, newId });
  const c = createDoc(store, { kbId: kb.id, title: 'C' }, { now: () => 4, newId });
  const child = createDoc(store, { kbId: kb.id, parentId: a.id, title: 'A1' }, { now: () => 5, newId });
  return { store, kb, kb2, a, b, c, child };
}

const treeIds = (store: LocalStorageNoteStore, kbId: string, parentId: string | null) =>
  siblingsOf(store.listDocs(), kbId, parentId).map((d) => d.title);

describe('树结构操作与撤销', () => {
  it('固化显示顺序：只写有差异的 sortOrder，不改父子关系，走 putDoc + pending', () => {
    const { store, kb, a, b, c } = setup();
    applyOrderPatches(
      store,
      [
        { id: c.id, parentId: null, sortOrder: 1024 },
        { id: a.id, parentId: null, sortOrder: 2048 },
        { id: b.id, parentId: null, sortOrder: 3072 },
        { id: 'missing', parentId: null, sortOrder: 4096 },
      ],
      { now: () => 300, newId },
    );
    expect(treeIds(store, kb.id, null)).toEqual(['C', 'A', 'B']);
    expect(store.getDoc(c.id)?.updatedAt).toBe(300);
    expect(store.getDoc(c.id)?.dirty).toBe(true);
    expect(store.getDocPending(c.id)?.kind).toBe('put');
    expect(store.getDoc(c.id)?.parentId).toBeNull();
    // 已一致的 sortOrder 不重复写
    applyOrderPatches(store, [{ id: a.id, parentId: null, sortOrder: 2048 }], { now: () => 400, newId });
    expect(store.getDoc(a.id)?.updatedAt).toBe(300);
    // 空补丁是空操作
    applyOrderPatches(store, [], { now: () => 500, newId });
    expect(store.getDoc(a.id)?.updatedAt).toBe(300);
  });


  it('拖拽移动：变换排序并保留撤销前的完整快照，撤销后恢复原序', () => {
    const { store, kb, a, c } = setup();
    expect(treeIds(store, kb.id, null)).toEqual(['A', 'B', 'C']);
    const out = applyMove(store, c.id, { kbId: kb.id, parentId: null, index: 0 }, { now: () => 100, newId });
    expect(out.ok).toBe(true);
    expect(treeIds(store, kb.id, null)).toEqual(['C', 'A', 'B']);
    expect(store.getDoc(c.id)?.dirty).toBe(true);
    expect(store.getDoc(c.id)?.updatedAt).toBe(100);

    if (!out.ok) throw new Error('unreachable');
    const reverted = revertStructUndo(store, out.undo, { now: () => 200, newId });
    expect(reverted).toBeGreaterThan(0);
    expect(treeIds(store, kb.id, null)).toEqual(['A', 'B', 'C']);
    // 撤销也是一次 putDoc + pending，不改文档内容
    expect(store.getDocPending(a.id)?.kind).toBe('put');
  });

  it('移入子级预算新 sort_order 并挂到目标父级', () => {
    const { store, kb, c, a } = setup();
    const out = applyMove(store, c.id, { kbId: kb.id, parentId: a.id, index: 0 }, { now: () => 50, newId });
    expect(out.ok).toBe(true);
    expect(treeIds(store, kb.id, a.id)).toEqual(['C', 'A1']);
  });

  it('跨库移动改 kbId 并挂到目标库的父级；目标库不存在拒绝', () => {
    const { store, kb, kb2, b } = setup();
    const out = applyMove(store, b.id, { kbId: kb2.id, parentId: null, index: 0 }, { now: () => 70, newId });
    expect(out.ok).toBe(true);
    expect(store.getDoc(b.id)?.kbId).toBe(kb2.id);
    expect(treeIds(store, kb2.id, null)).toEqual(['B']);
    expect(precheckMove(store, b.id, 'missing-kb', null)).toBe('target-missing');
    expect(precheckMove(store, b.id, kb.id, b.id)).toBe('self');
  });

  it('重命名与置顶返回撤销条目；未变化不产生条目', () => {
    const { store, a } = setup();
    const renamed = applyRename(store, a.id, '  新标题  ', { now: () => 8, newId });
    expect(renamed?.label).toBe('rename');
    expect(store.getDoc(a.id)?.title).toBe('新标题');
    expect(applyRename(store, a.id, '新标题')).toBeNull();
    if (renamed) {
      revertStructUndo(store, renamed, { now: () => 9, newId });
      expect(store.getDoc(a.id)?.title).toBe('A');
    }
    const pinned = applyPin(store, a.id, true, { now: () => 10, newId });
    expect(pinned?.label).toBe('pin');
    expect(store.getDoc(a.id)?.pinned).toBe(true);
    if (pinned) revertStructUndo(store, pinned, { now: () => 11, newId });
    expect(store.getDoc(a.id)?.pinned).toBe(false);
  });

  it('手动重排按给定顺序写回；无效顺序不写', () => {
    const { store, kb, a, b, c } = setup();
    const entry = applyReorder(store, kb.id, null, [c.id, a.id, b.id], { now: () => 20, newId });
    expect(entry?.label).toBe('reorder');
    expect(treeIds(store, kb.id, null)).toEqual(['C', 'A', 'B']);
    expect(applyReorder(store, kb.id, null, ['bad'])).toBeNull();
  });
});