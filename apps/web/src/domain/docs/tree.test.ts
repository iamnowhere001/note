import { describe, expect, it } from 'vitest';
import type { LocalDoc } from '@note/sync';
import {
  ancestorsOf,
  canMoveDoc,
  depthOf,
  normalizeDocTree,
  planMoveOrder,
  reorderPatches,
  resolveDrop,
  siblingsOf,
  subtreeHeight,
  type MovePatch,
} from './tree.ts';

let seq = 0;
function doc(over: Partial<LocalDoc> & { id: string }): LocalDoc {
  seq += 1;
  return {
    kbId: 'kb1',
    parentId: null,
    title: over.id,
    content: '',
    icon: null,
    sortOrder: seq * 1024,
    pinned: false,
    createdAt: seq,
    clientCreatedAt: seq,
    updatedAt: seq,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
    ...over,
  };
}

function apply(docs: LocalDoc[], patches: MovePatch[]): LocalDoc[] {
  return docs.map((d) => {
    const p = patches.find((x) => x.id === d.id);
    return p ? { ...d, parentId: p.parentId, sortOrder: p.sortOrder } : d;
  });
}

describe('文档树归一化', () => {
  it('按父链与前序构建树；父级缺失/已删/跨库挂回根并记录诊断', () => {
    const docs = [
      doc({ id: 'a', sortOrder: 1024 }),
      doc({ id: 'b', parentId: 'a', sortOrder: 1024 }),
      doc({ id: 'c', parentId: 'missing', sortOrder: 2048 }),
      doc({ id: 'd', parentId: 'a', sortOrder: 2048, deletedAt: 5 }),
      doc({ id: 'e', kbId: 'kb2', sortOrder: 1024 }),
    ];
    const tree = normalizeDocTree(docs, 'kb1');
    expect(tree.roots.map((n) => n.doc.id)).toEqual(['a', 'c']);
    expect(tree.flat.map((n) => `${n.doc.id}@${n.depth}`)).toEqual(['a@1', 'b@2', 'c@1']);
    expect(tree.orphans).toEqual(['c']);
    expect(tree.byId.get('b')?.doc.parentId).toBe('a');
    expect(depthOf(docs, 'b')).toBe(2);
    expect(subtreeHeight(docs, 'a')).toBe(2);
    expect(ancestorsOf(docs, 'b').map((d) => d.id)).toEqual(['a']);
  });

  it('环按 (createdAt, id) 最小者断开并挂根，不丢文档', () => {
    const docs = [
      doc({ id: 'x', parentId: 'y', createdAt: 20, sortOrder: 1024 }),
      doc({ id: 'y', parentId: 'x', createdAt: 10, sortOrder: 2048 }),
      doc({ id: 'z', parentId: 'y', createdAt: 30, sortOrder: 3072 }),
    ];
    const tree = normalizeDocTree(docs, 'kb1');
    expect(tree.flat.map((n) => n.doc.id)).toEqual(['y', 'x', 'z']);
    expect(tree.orphans).toEqual(['y']);
    expect(tree.roots).toHaveLength(1);
  });
});

describe('移动校验与落点', () => {
  const base = () => {
    seq = 0;
    return [
      doc({ id: 'a', sortOrder: 1024 }),
      doc({ id: 'b', parentId: 'a', sortOrder: 1024 }),
      doc({ id: 'c', sortOrder: 2048 }),
    ];
  };

  it('拒绝移到自身、后代、跨库与超深', () => {
    const docs = base();
    expect(canMoveDoc(docs, 'a', 'a')).toEqual({ ok: false, reason: 'self' });
    expect(canMoveDoc(docs, 'a', 'b')).toEqual({ ok: false, reason: 'descendant' });
    expect(canMoveDoc(docs, 'a', 'other-kb-doc', 'kb1')).toEqual({ ok: false, reason: 'target-missing' });
    expect(canMoveDoc(docs, 'a', null, 'kb2')).toEqual({ ok: false, reason: 'cross-kb' });
    expect(canMoveDoc(docs, 'nope', null)).toEqual({ ok: false, reason: 'missing' });
    const deep = [doc({ id: 'a' }), doc({ id: 'c2' })];
    let parent = 'a';
    for (let i = 2; i <= 8; i += 1) {
      deep.push(doc({ id: `d${i}`, parentId: parent }));
      parent = `d${i}`;
    }
    expect(canMoveDoc(deep, 'c2', 'd8')).toEqual({ ok: false, reason: 'depth' });
    expect(canMoveDoc(deep, 'c2', 'd7').ok).toBe(true);
  });

  it('拖拽落点：before/after 落同级，inside 落子级末尾；非法落点返回 null', () => {
    const docs = base();
    expect(resolveDrop(docs, 'kb1', 'c', 'a', 'before')).toEqual({ parentId: null, index: 0 });
    expect(resolveDrop(docs, 'kb1', 'c', 'a', 'after')).toEqual({ parentId: null, index: 1 });
    expect(resolveDrop(docs, 'kb1', 'c', 'a', 'inside')).toEqual({ parentId: 'a', index: 1 });
    expect(resolveDrop(docs, 'kb1', 'a', 'b', 'inside')).toBeNull();
    expect(resolveDrop(docs, 'kb1', 'a', null, 'after')).toEqual({ parentId: null, index: 1 });
  });

  it('排序：优先取相邻中点，无空隙时局部重排', () => {
    const docs = [
      doc({ id: 'a', sortOrder: 1024 }),
      doc({ id: 'b', sortOrder: 3072 }),
      doc({ id: 'c', sortOrder: 4096 }),
    ];
    expect(planMoveOrder(docs, 'kb1', 'c', null, 1)).toEqual([{ id: 'c', parentId: null, sortOrder: 2048 }]);
    expect(planMoveOrder(docs, 'kb1', 'c', null, 0)).toEqual([{ id: 'c', parentId: null, sortOrder: 0 }]);
    expect(planMoveOrder([], 'kb1', 'c', null, 0)).toEqual([{ id: 'c', parentId: null, sortOrder: 1024 }]);

    const tight = [
      doc({ id: 'a', sortOrder: 1024 }),
      doc({ id: 'b', sortOrder: 1025 }),
      doc({ id: 'c', sortOrder: 4096 }),
    ];
    const patches = planMoveOrder(tight, 'kb1', 'c', null, 1);
    expect(patches).toEqual([
      { id: 'c', parentId: null, sortOrder: 2048 },
      { id: 'b', parentId: null, sortOrder: 3072 },
    ]);

    const moved = apply(tight, patches);
    expect(siblingsOf(moved, 'kb1', null).map((d) => d.id)).toEqual(['a', 'c', 'b']);
  });

  it('手动重排：忽略相同位置，返回真正变动的 sortOrder', () => {
    const docs = base();
    const patches = reorderPatches(docs, 'kb1', null, ['c', 'a']);
    expect(patches).toEqual([
      { id: 'c', parentId: null, sortOrder: 1024 },
      { id: 'a', parentId: null, sortOrder: 2048 },
    ]);
    expect(reorderPatches(docs, 'kb1', null, ['a', 'b'])).toEqual([]);
    expect(reorderPatches(docs, 'kb1', null, ['c'])).toEqual([]);
  });
});