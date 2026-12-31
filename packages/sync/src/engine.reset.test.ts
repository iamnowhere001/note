/** ADR-0066：pull reset / minCursor 推进不清空本地数据，快照完整落地后再对账；分阶段进度 */
import { describe, expect, it } from 'vitest';
import type { DocSnapshot, KbSnapshot, PushResult, SnapshotResponse } from '@note/core';
import { DOCS_SNAPSHOT_DONE, type LocalDoc, type LocalKb } from './docs-store.ts';
import { SyncEngine, type SyncProgress } from './engine.ts';
import { InMemoryStore, type LocalNote } from './store.ts';
import { fakeTransport, newId, snap, type Script } from './test-fixtures.ts';

const LIM = { push: 20, pull: 50 };

function note(over: Partial<LocalNote> & { id: string }): LocalNote {
  return {
    content: '正文',
    createdAt: 1,
    clientCreatedAt: 1,
    updatedAt: 10,
    pinned: false,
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

function mkKb(over: Partial<LocalKb> = {}): LocalKb {
  return {
    id: newId(),
    title: '知识库',
    description: '',
    icon: null,
    sortOrder: 1024,
    pinned: false,
    createdAt: 1,
    updatedAt: 10,
    deletedAt: null,
    serverRev: 1,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
    ...over,
  };
}

function mkDoc(kbId: string, over: Partial<LocalDoc> = {}): LocalDoc {
  return {
    id: newId(),
    kbId,
    parentId: null,
    title: '文档',
    content: '正文',
    icon: null,
    sortOrder: 1024,
    pinned: false,
    createdAt: 1,
    clientCreatedAt: 1,
    updatedAt: 10,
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

function kbSnapOf(kb: LocalKb, over: Partial<KbSnapshot> = {}): KbSnapshot {
  return {
    id: kb.id,
    title: kb.title,
    description: kb.description,
    icon: kb.icon,
    sortOrder: kb.sortOrder,
    pinned: kb.pinned,
    createdAt: kb.createdAt,
    updatedAt: kb.updatedAt,
    deletedAt: kb.deletedAt,
    rev: 1,
    ...over,
  };
}

function docSnapOf(doc: LocalDoc, over: Partial<DocSnapshot> = {}): DocSnapshot {
  return {
    id: doc.id,
    kbId: doc.kbId,
    parentId: doc.parentId,
    title: doc.title,
    content: doc.content,
    icon: doc.icon,
    sortOrder: doc.sortOrder,
    pinned: doc.pinned,
    createdAt: doc.createdAt,
    clientCreatedAt: doc.clientCreatedAt,
    updatedAt: doc.updatedAt,
    deletedAt: doc.deletedAt,
    conflictOf: doc.conflictOf,
    attachmentIds: [...doc.attachmentIds],
    rev: 1,
    ...over,
  };
}

function applied(m: Parameters<NonNullable<Script['onPush']>>[0][number], rev: number): PushResult {
  if (m.type === 'note.put') {
    return { mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { content: m.payload.content, rev }) };
  }
  if (m.type === 'setting.put') {
    return { mutationId: m.mutationId, status: 'applied', setting: { value: m.payload.value, rev } };
  }
  return { mutationId: m.mutationId, status: 'applied', note: null };
}

function setup(script: Script, store = new InMemoryStore(), opts: { docs?: boolean; cursor?: number } = {}) {
  const { transport, calls } = fakeTransport(script);
  store.putMeta({ ...store.getMeta(), cursor: opts.cursor ?? 5 });
  if (opts.docs) store.putLocalMeta(DOCS_SNAPSHOT_DONE, '1');
  let now = 1_766_100_000_000;
  const engine = new SyncEngine({
    store,
    ...(opts.docs ? { docsStore: store } : {}),
    transport,
    deviceId: 'dev-reset-01',
    now: () => now,
    newId,
    ...(script.onProgress ? { onProgress: script.onProgress } : {}),
  });
  return { engine, store, calls, setNow: (t: number) => (now = t) };
}

function resetPull(after: number, minCursor = 12) {
  return {
    status: 200,
    body: { changes: [], nextCursor: after, hasMore: false, minCursor, reset: true, limits: LIM },
  };
}

function snapshotBody(over: Partial<SnapshotResponse> = {}): SnapshotResponse {
  return {
    notes: [],
    setting: null,
    nextAfter: null,
    hasMore: false,
    snapshotCursor: 12,
    limits: LIM,
    ...over,
  };
}

describe('SyncEngine：重置保留本地未同步内容（ADR-0066）', () => {
  it('reset：dirty 卡片保留并最终推送，快照里已不存在的干净副本被清理', async () => {
    const store = new InMemoryStore();
    store.putNote(note({ id: 'mine', content: '我的本地修改', serverRev: 2, dirty: true, localEditSeq: 3 }));
    store.putNote(note({ id: 'old', content: '旧本地缓存', serverRev: 1 }));
    const { engine, calls } = setup(
      {
        onPush(mutations) {
          if (calls.pushBodies.length === 1) {
            return {
              status: 200,
              body: {
                results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'retry' as const })),
                cursor: 5,
                limits: LIM,
              },
            };
          }
          return { status: 200, body: { results: mutations.map((m) => applied(m, 6)), cursor: 12, limits: LIM } };
        },
        onPull(after) {
          if (after === 5) return resetPull(after);
          return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 12, limits: LIM } };
        },
        onSnapshot() {
          return {
            status: 200,
            body: snapshotBody({
              notes: [
                snap('fresh', { content: '重建后的卡片', rev: 1 }),
                snap('mine', { content: '远端版本', rev: 5 }),
              ],
            }),
          };
        },
      },
      store,
    );
    const s1 = await engine.syncOnce();
    expect(s1).toMatchObject({ reset: true, needsRetry: true, pushed: 0 });
    expect(store.getNote('old')).toBeNull();
    expect(store.getNote('fresh')).toMatchObject({ content: '重建后的卡片', serverRev: 1, dirty: false });
    expect(store.getNote('mine')).toMatchObject({ content: '我的本地修改', serverRev: 2, dirty: true });
    expect(calls.pushBodies[0]![0]).toMatchObject({
      type: 'note.put',
      noteId: 'mine',
      baseRev: 2,
      payload: { content: '我的本地修改' },
    });

    const s2 = await engine.syncOnce();
    expect(s2).toMatchObject({ needsRetry: false, pushed: 1 });
    expect(store.getNote('mine')).toMatchObject({ content: '我的本地修改', serverRev: 6, dirty: false });
    expect(calls.pushBodies[1]![0]).toMatchObject({ type: 'note.put', noteId: 'mine', baseRev: 2 });
    expect(store.getMeta().cursor).toBe(12);
  });

  it('reset：待发删除保留并继续推送；快照里已不存在的待发删除直接清掉', async () => {
    const store = new InMemoryStore();
    store.putNote(note({ id: 'still-here', serverRev: 1 }));
    store.putNote(note({ id: 'gone-on-server', serverRev: 1 }));
    const { engine, calls } = setup(
      {
        onPush(mutations) {
          if (calls.pushBodies.length === 1) {
            return {
              status: 200,
              body: {
                results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'retry' as const })),
                cursor: 5,
                limits: LIM,
              },
            };
          }
          return { status: 200, body: { results: mutations.map((m) => applied(m, 6)), cursor: 12, limits: LIM } };
        },
        onPull(after) {
          if (after === 5) return resetPull(after);
          return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 12, limits: LIM } };
        },
        onSnapshot() {
          return {
            status: 200,
            body: snapshotBody({ notes: [snap('still-here', { content: '远端仍保留', rev: 2 })] }),
          };
        },
      },
      store,
    );
    engine.purgeNote('still-here');
    engine.purgeNote('gone-on-server');
    const s1 = await engine.syncOnce();
    expect(s1).toMatchObject({ reset: true, needsRetry: true });
    expect(store.getPending('gone-on-server')).toBeNull();
    expect(store.listPending().map((p) => p.noteId)).toEqual(['still-here']);

    const s2 = await engine.syncOnce();
    expect(s2).toMatchObject({ needsRetry: false });
    const pushed = calls.pushBodies[1]!.map((m) => (m.type === 'note.delete' ? m.noteId : m.type));
    expect(pushed).toEqual(['still-here']);
    expect(store.getPending('still-here')).toBeNull();
    expect(store.listPending()).toEqual([]);
  });

  it('reset 后快照中途失败：本地不删、游标不推进；下次同步重试快照并完成对账', async () => {
    const store = new InMemoryStore();
    store.putNote(note({ id: 'old', content: '旧本地缓存', serverRev: 1 }));
    let snapshotCalls = 0;
    const { engine, calls } = setup(
      {
        onPull(after) {
          if (after === 5) return resetPull(after);
          return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 12, limits: LIM } };
        },
        onSnapshot() {
          snapshotCalls += 1;
          if (snapshotCalls === 1) return { status: 500, body: { error: 'server_error', message: 'boom' } };
          return {
            status: 200,
            body: snapshotBody({ notes: [snap('fresh', { content: '重建后的卡片', rev: 1 })] }),
          };
        },
      },
      store,
    );
    const s1 = await engine.syncOnce();
    expect(s1).toMatchObject({ needsRetry: true, interrupted: 'snapshot' });
    expect(store.getNote('old')).not.toBeNull();
    expect(store.getMeta().cursor).toBe(0);

    const s2 = await engine.syncOnce();
    expect(s2).toMatchObject({ needsRetry: false });
    expect(store.getNote('old')).toBeNull();
    expect(store.getNote('fresh')).toMatchObject({ content: '重建后的卡片' });
    expect(store.getMeta().cursor).toBe(12);
    expect(calls.pushBodies).toHaveLength(0);
  });

  it('reset：dirty 设置保留，不被快照覆盖，随后推送成功', async () => {
    const store = new InMemoryStore();
    store.putSetting({ value: { theme: 'dark' }, serverRev: 1, dirty: true, localEditSeq: 2, pending: null });
    const { engine, calls } = setup(
      {
        onPush(mutations) {
          if (calls.pushBodies.length === 1) {
            return {
              status: 200,
              body: {
                results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'retry' as const })),
                cursor: 5,
                limits: LIM,
              },
            };
          }
          return { status: 200, body: { results: mutations.map((m) => applied(m, 5)), cursor: 12, limits: LIM } };
        },
        onPull(after) {
          if (after === 5) return resetPull(after);
          return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 12, limits: LIM } };
        },
        onSnapshot() {
          return {
            status: 200,
            body: snapshotBody({ setting: { value: { theme: 'light' }, rev: 4 } }),
          };
        },
      },
      store,
    );
    const s1 = await engine.syncOnce();
    expect(s1).toMatchObject({ reset: true, needsRetry: true });
    expect(store.getSetting()).toMatchObject({ value: { theme: 'dark' }, dirty: true });
    const s2 = await engine.syncOnce();
    expect(s2).toMatchObject({ needsRetry: false });
    expect(calls.pushBodies[1]![0]).toMatchObject({
      type: 'setting.put',
      baseRev: 1,
      payload: { value: { theme: 'dark' } },
    });
    expect(store.getSetting()).toMatchObject({ value: { theme: 'dark' }, serverRev: 5, dirty: false, pending: null });
  });

  it('reset 文档域：dirty 文档保留并推送，快照里已不存在的干净文档被清理，远端知识库保留', async () => {
    const store = new InMemoryStore();
    const kb = mkKb();
    const cleanDoc = mkDoc(kb.id, { content: '远端干净文档' });
    const dirtyDoc = mkDoc(kb.id, { content: '本地草稿', dirty: true, localEditSeq: 3 });
    const goneDoc = mkDoc(kb.id, { content: '远端已删文档' });
    store.putKb(kb);
    store.putDoc(cleanDoc);
    store.putDoc(dirtyDoc);
    store.putDoc(goneDoc);
    const { engine, calls } = setup(
      {
        onPush(mutations) {
          if (calls.pushBodies.length === 1) {
            return {
              status: 200,
              body: {
                results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'retry' as const })),
                cursor: 5,
                limits: LIM,
              },
            };
          }
          return {
            status: 200,
            body: {
              results: mutations.map((m) =>
                m.type === 'doc.put'
                  ? {
                      mutationId: m.mutationId,
                      status: 'applied' as const,
                      doc: docSnapOf(dirtyDoc, { content: '本地草稿', rev: 2 }),
                    }
                  : { mutationId: m.mutationId, status: 'applied' as const },
              ),
              cursor: 12,
              limits: LIM,
            },
          };
        },
        onPull(after) {
          if (after === 5) return resetPull(after);
          return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 12, limits: LIM } };
        },
        onSnapshot(_after, _limit, _call, opts) {
          if (opts?.entities?.includes('doc')) {
            return {
              status: 200,
              body: snapshotBody({
                knowledgeBases: [kbSnapOf(kb, { rev: 2 })],
                docs: [docSnapOf(cleanDoc, { rev: 2 }), docSnapOf(dirtyDoc, { content: '远端版本', rev: 9 })],
              }),
            };
          }
          return { status: 200, body: snapshotBody() };
        },
      },
      store,
      { docs: true },
    );
    const s1 = await engine.syncOnce();
    expect(s1).toMatchObject({ reset: true, needsRetry: true });
    expect(store.getDoc(goneDoc.id)).toBeNull();
    expect(store.getDoc(cleanDoc.id)).toMatchObject({ content: '远端干净文档', serverRev: 2, dirty: false });
    expect(store.getDoc(dirtyDoc.id)).toMatchObject({ content: '本地草稿', dirty: true });
    expect(store.getKb(kb.id)).toMatchObject({ serverRev: 2, dirty: false });

    const s2 = await engine.syncOnce();
    expect(s2).toMatchObject({ needsRetry: false });
    expect(calls.pushBodies[1]!.map((m) => m.type)).toEqual(['doc.put']);
    expect(store.getDoc(dirtyDoc.id)).toMatchObject({ content: '本地草稿', serverRev: 2, dirty: false });
  });

  it('进度：快照分页回调 phase=snapshot 与已取回条数，随后增量拉取回调 phase=pull', async () => {
    const progress: SyncProgress[] = [];
    const store = new InMemoryStore();
    store.putMeta({ ...store.getMeta(), cursor: 0 });
    const { engine } = setup(
      {
        onProgress: (p) => progress.push(p),
        onPush() {
          return { status: 200, body: { results: [], cursor: 12, limits: LIM } };
        },
        onPull(after) {
          return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 12, limits: LIM } };
        },
        onSnapshot(after) {
          if (after === null) {
            return {
              status: 200,
              body: snapshotBody({
                notes: [snap('s1', { rev: 1 })],
                nextAfter: 's1',
                hasMore: true,
                snapshotCursor: 12,
              }),
            };
          }
          return {
            status: 200,
            body: snapshotBody({ notes: [snap('s2', { rev: 1 })], nextAfter: 's2', hasMore: false }),
          };
        },
      },
      store,
      { docs: false, cursor: 0 },
    );
    await engine.syncOnce();
    const snapPages = progress.filter((p) => p.phase === 'snapshot');
    expect(snapPages.map((p) => p.pulled)).toEqual([1, 2]);
    expect(progress.some((p) => p.phase === 'pull')).toBe(true);
    expect(progress.at(-1)).toEqual({ pushed: 0, remaining: 0 });
  });
});
