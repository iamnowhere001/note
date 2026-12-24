import { describe, expect, it } from 'vitest';
import { DEFAULT_META, SyncEngine, type SyncTransport } from '@note/sync';
import type { DocPutPayload, KbPutPayload, MutationInput, SyncResponse } from '@note/core';
import { LocalStorageNoteStore } from '../../store/store.ts';
import { createDoc, createKb, moveDoc, restoreDoc, softDeleteDoc, softDeleteKb, updateDoc, updateKb } from './localActions.ts';
import {
  readDocsLastRead,
  readDocsOutlineOpen,
  readDocsTreeState,
  readDocsViewMode,
  writeDocsLastRead,
  writeDocsOutlineOpen,
  writeDocsTreeState,
  writeDocsViewMode,
} from './prefs.ts';

let seq = 0;
const newId = () => `id-${(seq += 1).toString().padStart(4, '0')}`;

function freshStore(): LocalStorageNoteStore {
  return new LocalStorageNoteStore(`note.test.${Math.random()}`);
}

describe('文档域本地写入动作（离线可写）', () => {
  it('创建/修改/软删/恢复知识库与文档，并立即写入待发 mutation 与脏标记', () => {
    const store = freshStore();
    const kb = createKb(store, { title: '  工作  ', description: '例会' }, { now: () => 100, newId });
    expect(kb.title).toBe('工作');
    expect(kb.dirty).toBe(true);
    expect(store.getDocPending(kb.id)?.entityType).toBe('kb');
    const updatedKb = updateKb(store, kb.id, { title: '工作 2' }, { now: () => 200, newId });
    expect(updatedKb.localEditSeq).toBe(2);
    expect(updatedKb.title).toBe('工作 2');
    expect(store.getDocPending(kb.id)?.editSeq).toBe(2);

    const doc = createDoc(store, { kbId: kb.id, title: '会议纪要', content: '# 结论\n确定方案' }, { now: () => 300, newId });
    expect(doc.sortOrder).toBe(1024);
    expect(doc.dirty).toBe(true);
    expect(store.getDocPending(doc.id)?.entityType).toBe('doc');
    expect(store.listDocHistory(doc.id)).toHaveLength(1);

    const edited = updateDoc(store, doc.id, { content: '更新后的正文' }, { now: () => 400, newId });
    expect(edited.localEditSeq).toBe(2);
    expect(store.getDoc(doc.id)?.content).toBe('更新后的正文');
    expect(store.listDocHistory(doc.id)).toHaveLength(1); // 60s 内合并
    expect(store.getDocPending(doc.id)?.editSeq).toBe(2);
  });

  it('知识库与文档图标创建/更换/移除均落库并写入待发 mutation', () => {
    const store = freshStore();
    const kb = createKb(store, { title: '增援未来', icon: '📈' }, { now: () => 100, newId });
    expect(kb.icon).toBe('📈');
    expect(store.getDocPending(kb.id)?.payload?.icon).toBe('📈');
    expect(updateKb(store, kb.id, { icon: '🧠' }, { now: () => 200, newId }).icon).toBe('🧠');
    expect(updateKb(store, kb.id, { icon: null }, { now: () => 300, newId }).icon).toBeNull();

    const doc = createDoc(store, { kbId: kb.id, title: '图标文档' }, { now: () => 400, newId });
    expect(updateDoc(store, doc.id, { icon: '🎯' }, { now: () => 500, newId }).icon).toBe('🎯');
    expect(store.getDocPending(doc.id)?.payload?.icon).toBe('🎯');
    expect(updateDoc(store, doc.id, { icon: null }, { now: () => 600, newId }).icon).toBeNull();
  });

  it('软删文档将直接子文档按原顺序上移；恢复时父级已删则落根', () => {
    const store = freshStore();
    const kb = createKb(store, { title: '库' }, { now: () => 1, newId });
    const a = createDoc(store, { kbId: kb.id, title: 'A' }, { now: () => 2, newId });
    const b = createDoc(store, { kbId: kb.id, parentId: a.id, title: 'B' }, { now: () => 3, newId });
    const c = createDoc(store, { kbId: kb.id, parentId: a.id, title: 'C' }, { now: () => 4, newId });
    const d = createDoc(store, { kbId: kb.id, title: 'D' }, { now: () => 5, newId });

    softDeleteDoc(store, a.id, { now: () => 6, newId });
    expect(store.getDoc(a.id)?.deletedAt).toBe(6);
    const lifted = store
      .listDocs()
      .filter((x) => x.parentId === null && x.deletedAt === null)
      .sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id));
    expect(lifted.map((x) => x.title)).toEqual(['B', 'C', 'D']);
    expect(store.getDoc(b.id)?.parentId).toBeNull();
    expect(store.getDoc(c.id)?.parentId).toBeNull();
    expect(d.id).toBeTruthy();

    softDeleteDoc(store, b.id, { now: () => 7, newId });
    softDeleteKb(store, kb.id, { now: () => 8, newId });
    // 知识库已删时恢复文档落根
    const restored = restoreDoc(store, b.id, { now: () => 9, newId });
    expect(restored.parentId).toBeNull();
    expect(restored.deletedAt).toBeNull();
  });

  it('移动校验同库、成环与树深上限 8', () => {
    const store = freshStore();
    const kb = createKb(store, { title: '库' }, { now: () => 1, newId });
    const root = createDoc(store, { kbId: kb.id, title: '根' }, { now: () => 2, newId });
    const child = createDoc(store, { kbId: kb.id, parentId: root.id, title: '子' }, { now: () => 3, newId });
    expect(() => moveDoc(store, root.id, child.id, { now: () => 4, newId })).toThrow('后代');
    expect(() => moveDoc(store, root.id, root.id, { now: () => 4, newId })).toThrow('自身');
    expect(moveDoc(store, child.id, null, { now: () => 5, newId }).parentId).toBeNull();

    let parent = root;
    for (let i = 2; i <= 8; i += 1) {
      parent = createDoc(store, { kbId: kb.id, parentId: parent.id, title: `层${i}` }, { now: () => 10 + i, newId });
    }
    expect(() => moveDoc(store, child.id, parent.id, { now: () => 99, newId })).toThrow('深度');
  });

  it('典型文档本地写平均 < 50ms', () => {
    const store = freshStore();
    const kb = createKb(store, { title: '性能' }, { now: () => 1, newId });
    const content = '正文'.repeat(2500);
    const doc = createDoc(store, { kbId: kb.id, title: '大字文档', content }, { now: () => 2, newId });
    const start = performance.now();
    for (let i = 0; i < 20; i += 1) {
      updateDoc(store, doc.id, { content: `${content}${i}` }, { now: () => 10_000 + i * 70_000, newId });
    }
    const avg = (performance.now() - start) / 20;
    expect(avg).toBeLessThan(50);
  });
});

describe('本机偏好（local_meta）与导出隔离', () => {
  it('偏好键读写并自动忽略损坏 JSON；不进入导出快照', () => {
    const store = freshStore();
    writeDocsViewMode(store, 'list');
    writeDocsOutlineOpen(store, true);
    writeDocsLastRead(store, { kbId: 'k1', docId: 'd1', updatedAt: 123 });
    writeDocsTreeState(store, 'k1', { expanded: ['d1', 'd2'], collapsed: ['d3'] });
    expect(readDocsViewMode(store)).toBe('list');
    expect(readDocsOutlineOpen(store)).toBe(true);
    expect(readDocsLastRead(store)).toEqual({ kbId: 'k1', docId: 'd1', updatedAt: 123 });
    expect(readDocsTreeState(store, 'k1')).toEqual({ expanded: ['d1', 'd2'], collapsed: ['d3'] });
    store.putLocalMeta('docs_tree_state:bad', '{broken');
    expect(readDocsTreeState(store, 'bad')).toEqual({ expanded: [] });

    const kb = createKb(store, { title: '私库' }, { now: () => 1, newId });
    createDoc(store, { kbId: kb.id, title: '私文档', content: '不导出' }, { now: () => 2, newId });
    const exported = store.exportAll();
    expect(exported).not.toContain('私文档');
    expect(exported).not.toContain('docs_view_mode');
    expect(exported).not.toContain('docs_last_read');
  });
});

describe('离线写后联网收敛', () => {
  it('断网时保留本机 dirty/pending，恢复后单轮同步落地快照并清空待发', async () => {
    const store = freshStore();
    store.putMeta({ ...DEFAULT_META, cursor: 5 });
    store.putLocalMeta('docs_snapshot_done', '1');
    const kb = createKb(store, { title: '库' }, { now: () => 1, newId });
    const doc = createDoc(store, { kbId: kb.id, title: '离线文档', content: '离线正文' }, { now: () => 2, newId });
    updateDoc(store, doc.id, { content: '离线正文 v2' }, { now: () => 3, newId });

    let online = false;
    const server = { rev: 0 };
    const transport: SyncTransport = {
      async sync(_deviceId: string, mutations: MutationInput[], _after: number, _limit: number): Promise<{ status: number; body: SyncResponse }> {
        if (!online) throw new Error('offline');
        server.rev += 1;
        const results = mutations.map((m) => {
          const rev = server.rev;
          if (m.type === 'kb.put') {
            return {
              mutationId: m.mutationId,
              status: 'applied' as const,
              kb: { id: m.kbId, ...(m.payload as KbPutPayload), updatedAt: 1000, rev },
            };
          }
          if (m.type === 'doc.put') {
            return {
              mutationId: m.mutationId,
              status: 'applied' as const,
              doc: {
                id: m.docId,
                ...(m.payload as DocPutPayload),
                clientCreatedAt: (m.payload as DocPutPayload).createdAt,
                updatedAt: 1000,
                rev,
              },
            };
          }
          return { mutationId: m.mutationId, status: 'applied' as const };
        });
        return {
          status: 200,
          body: { results, changes: [], nextCursor: 5, hasMore: false, minCursor: 0, limits: { push: 20, pull: 50 } },
        };
      },
      async snapshot() {
        return {
          status: 200,
          body: { notes: [], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 0, limits: { push: 20, pull: 50 } },
        };
      },
    };
    const engine = new SyncEngine({ store, docsStore: store, transport, deviceId: 'dev-1', newId });
    const offline = await engine.syncOnce();
    expect(offline.needsRetry).toBe(true);
    expect(store.getDoc(doc.id)?.content).toBe('离线正文 v2');
    expect(store.getDoc(doc.id)?.dirty).toBe(true);
    expect(store.listDocPending().length).toBeGreaterThan(0);

    online = true;
    const summary = await engine.syncOnce();
    expect(summary.needsRetry).toBe(false);
    expect(store.getDoc(doc.id)?.content).toBe('离线正文 v2');
    expect(store.getDoc(doc.id)?.dirty).toBe(false);
    expect(store.getDoc(doc.id)?.serverRev).toBeGreaterThan(0);
    expect(store.getKb(kb.id)?.dirty).toBe(false);
    expect(store.listDocPending()).toEqual([]);
  });
});
