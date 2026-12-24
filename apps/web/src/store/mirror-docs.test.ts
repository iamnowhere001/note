import { describe, expect, it } from 'vitest';
import { DEFAULT_META, type DocHistoryEntry, type LocalDoc, type LocalKb } from '@note/sync';
import { attachMirrorDocs } from './mirror-docs.ts';
import { MirrorNoteStore, type MirrorTransport } from './mirror-store.ts';
import type { SnapshotData, StoreOp } from './sqlite-protocol.ts';

const T = 1_700_000_000_000;

function kb(id: string): LocalKb {
  return { id, title: `库 ${id}`, description: '', icon: null, sortOrder: 0, pinned: false, createdAt: T, updatedAt: T, deletedAt: null, serverRev: 1, dirty: false, localEditSeq: 0, neverSynced: false };
}

function doc(id: string, kbId: string): LocalDoc {
  return { id, kbId, parentId: null, title: `文档 ${id}`, content: '正文', icon: null, sortOrder: 0, pinned: false, createdAt: T, clientCreatedAt: T, updatedAt: T, deletedAt: null, conflictOf: null, attachmentIds: [], serverRev: 1, dirty: false, localEditSeq: 0, neverSynced: false };
}

class TestMirror extends MirrorNoteStore {
  readonly kind = 'sqlite' as const;
  ops: StoreOp[] = [];
  transportDocHistory: DocHistoryEntry[] = [];
  constructor(snapshot: SnapshotData) {
    super(snapshot);
    attachMirrorDocs(this);
    const transport: MirrorTransport = {
      sendOp: (op) => this.ops.push(op),
      search: async () => [],
      listHistory: async () => [],
      docHistory: async () => this.transportDocHistory,
    };
    this.setTransport(transport);
  }
  close(): void {}
}

function snapshot(): SnapshotData {
  return {
    notes: {},
    pending: {},
    setting: null,
    meta: { ...DEFAULT_META },
    kbs: { k1: kb('k1') },
    docs: { d1: doc('d1', 'k1') },
    docPending: {},
    localMeta: { docs_view_mode: 'tree' },
  };
}

describe('镜像 store 文档域', () => {
  it('从快照加载知识库/文档/偏好，读取隔离；写入发出对应持久化操作并推进 docRevision', () => {
    const store = new TestMirror(snapshot());
    expect(store.listKbs().map((k) => k.id)).toEqual(['k1']);
    expect(store.listDocs().map((d) => d.id)).toEqual(['d1']);
    expect(store.getLocalMeta('docs_view_mode')).toBe('tree');
    const copy = store.getDoc('d1')!;
    copy.content = '外部修改';
    expect(store.getDoc('d1')?.content).toBe('正文');
    const rev0 = store.docRevision();

    store.putDoc({ ...doc('d2', 'k1'), dirty: true, localEditSeq: 1, serverRev: 0, neverSynced: true });
    expect(store.docRevision()).toBeGreaterThan(rev0);
    expect(store.ops.at(-1)?.type).toBe('putDoc');
    store.putDocPending({
      mutationId: 'm1', entityType: 'doc', entityId: 'd2', baseRev: 0, editSeq: 1, kind: 'put',
      payload: { kbId: 'k1', parentId: null, title: '文档 d2', content: '正文', icon: null, sortOrder: 0, pinned: false, createdAt: T, deletedAt: null, conflictOf: null, attachmentIds: [] },
      createdAt: T,
    });
    expect(store.ops.at(-1)?.type).toBe('putDocPending');
    store.putLocalMeta('docs_outline_open', 'true');
    expect(store.ops.at(-1)?.type).toBe('putLocalMeta');
    const rev1 = store.docRevision();
    store.putLocalMeta('docs_outline_open', 'false');
    expect(store.docRevision()).toBe(rev1);

    store.deleteDoc('d2');
    expect(store.getDoc('d2')).toBeNull();
    store.deleteDocPending('d2');
    expect(store.listDocPending()).toEqual([]);
  });

  it('本机历史缓存按 60s 合并/相同跳过并合并持久层结果；重命名与删除同步持久化', async () => {
    const store = new TestMirror(snapshot());
    store.recordDocHistory('d1', '标题', 'v1', T);
    store.recordDocHistory('d1', '标题', 'v1', T + 1000);
    expect(store.listDocHistory('d1')).toHaveLength(1);
    store.recordDocHistory('d1', '标题', 'v2', T + 20_000);
    expect(store.listDocHistory('d1')[0]?.content).toBe('v2');
    expect(store.ops.filter((o) => o.type === 'putDocHistory')).toHaveLength(2);
    store.recordDocHistory('d1', '标题', 'v1', T + 21_000, { forceNew: true });
    expect(store.listDocHistory('d1').map((e) => e.content)).toEqual(['v1', 'v2']);
    expect(store.ops.at(-1)).toMatchObject({ type: 'putDocHistory', content: 'v1', forceNew: true });

    store.transportDocHistory = [{ id: 9, docId: 'd1', title: '标题', content: '持久层', savedAt: T - 1000, name: null }];
    const merged = await store.fetchDocHistory('d1');
    expect(merged.map((e) => e.content)).toEqual(['v1', 'v2', '持久层']);
    store.renameDocHistory(9, '旧版');
    expect(store.ops.at(-1)?.type).toBe('renameDocHistory');
    store.deleteDocHistory(9);
    expect(store.ops.at(-1)?.type).toBe('deleteDocHistory');
  });

  it('resetDocsData 只清文档域与偏好并发出操作；clearAll 清空全部', () => {
    const store = new TestMirror(snapshot());
    store.resetDocsData();
    expect(store.listKbs()).toEqual([]);
    expect(store.listDocs()).toEqual([]);
    expect(store.getLocalMeta('docs_view_mode')).toBeNull();
    expect(store.ops.at(-1)?.type).toBe('resetDocsData');
    store.putKb(kb('k2'));
    store.clearAll();
    expect(store.listKbs()).toEqual([]);
  });
});
