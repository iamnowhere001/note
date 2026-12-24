import { describe, expect, it } from 'vitest';
import { LocalStorageNoteStore } from '../../store/store.ts';
import { createDoc, createKb, softDeleteDoc, softDeleteKb } from './localActions.ts';
import { purgeDoc, purgeKb, purgeTrashDocs, restoreKbSoft } from './purgeActions.ts';

let seq = 0;
const newId = () => `id-${(seq += 1).toString().padStart(4, '0')}`;

function synced(store: LocalStorageNoteStore, id: string, rev = 3): void {
  const doc = store.getDoc(id);
  if (doc) store.putDoc({ ...doc, serverRev: rev, neverSynced: false, dirty: false });
  const kb = store.getKb(id);
  if (kb) store.putKb({ ...kb, serverRev: rev, neverSynced: false, dirty: false });
}

describe('回收站彻底删除', () => {
  it('从未上传的文档只删本地；已同步的文档登记 doc.delete 待发', () => {
    seq = 0;
    const store = new LocalStorageNoteStore(`note.test.${Math.random()}`);
    const kb = createKb(store, { title: '库' }, { now: () => 1, newId });
    const local = createDoc(store, { kbId: kb.id, title: '本地' }, { now: () => 2, newId });
    const remote = createDoc(store, { kbId: kb.id, title: '远端' }, { now: () => 3, newId });
    synced(store, remote.id);

    expect(purgeDoc(store, local.id, { now: () => 9, newId })).toBe(true);
    expect(store.getDoc(local.id)).toBeNull();
    expect(store.getDocPending(local.id)).toBeNull();

    purgeDoc(store, remote.id, { now: () => 10, newId });
    expect(store.getDoc(remote.id)).toBeNull();
    const pending = store.getDocPending(remote.id);
    expect(pending).toMatchObject({ entityType: 'doc', kind: 'delete', baseRev: 3 });
    expect(purgeDoc(store, remote.id)).toBe(false);
  });

  it('彻底删除知识库：先给库内全部文档（含软删）登记 doc.delete，再登记 kb.delete 栅栏', () => {
    seq = 0;
    const store = new LocalStorageNoteStore(`note.test.${Math.random()}`);
    const kb = createKb(store, { title: '库' }, { now: () => 1, newId });
    const d1 = createDoc(store, { kbId: kb.id, title: '一' }, { now: () => 2, newId });
    const d2 = createDoc(store, { kbId: kb.id, title: '二' }, { now: () => 3, newId });
    synced(store, kb.id, 2);
    synced(store, d1.id, 4);
    synced(store, d2.id, 5);
    softDeleteDoc(store, d1.id, { now: () => 6, newId });
    const res = purgeKb(store, kb.id, { now: () => 7, newId });
    expect(res).toEqual({ docs: 2, kb: true });
    expect(store.getKb(kb.id)).toBeNull();
    expect(store.getDoc(d1.id)).toBeNull();
    expect(store.listDocPending().map((p) => `${p.entityType}:${p.kind}`).sort()).toEqual(['doc:delete', 'doc:delete', 'kb:delete']);
    // 从未上传的知识库不登记 kb.delete
    const localKb = createKb(store, { title: '本地库' }, { now: () => 8, newId });
    purgeKb(store, localKb.id, { now: () => 9, newId });
    expect(store.getDocPending(localKb.id)).toBeNull();
  });

  it('清空回收站批量删除文档与知识库；恢复知识库只清 deletedAt 不影响库内文档', () => {
    seq = 0;
    const store = new LocalStorageNoteStore(`note.test.${Math.random()}`);
    const kb = createKb(store, { title: '库' }, { now: () => 1, newId });
    const keep = createDoc(store, { kbId: kb.id, title: '保留' }, { now: () => 2, newId });
    const gone = createDoc(store, { kbId: kb.id, title: '删除' }, { now: () => 3, newId });
    softDeleteDoc(store, gone.id, { now: () => 4, newId });
    softDeleteKb(store, kb.id, { now: () => 5, newId });

    const restored = restoreKbSoft(store, kb.id, { now: () => 6, newId });
    expect(restored.deletedAt).toBeNull();
    expect(store.getDoc(keep.id)?.deletedAt).toBeNull();
    expect(store.getDoc(gone.id)?.deletedAt).toBe(4);

    softDeleteKb(store, kb.id, { now: () => 7, newId });
    const summary = purgeTrashDocs(store, { now: () => 8, newId });
    expect(summary.kbs).toBe(1);
    expect(summary.docs).toBe(2);
    expect(store.listKbs()).toHaveLength(0);
    expect(store.listDocs()).toHaveLength(0);
  });
});