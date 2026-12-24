/** M66-02 / ADR-0050：SyncEngine 文档域（出站顺序/重量预算、回执状态、拉取与广播、一次性文档快照与续跑） */
import { describe, expect, it } from 'vitest';
import type { DocPutPayload, DocSnapshot, KbSnapshot, PushResult, SnapshotResponse } from '@note/core';
import type { SyncNotice } from './apply.ts';
import {
  DOCS_SNAPSHOT_CURSOR,
  DOCS_SNAPSHOT_DOCS_AFTER,
  DOCS_SNAPSHOT_DONE,
  type DocPendingMutation,
  type LocalDoc,
  type LocalKb,
} from './docs-store.ts';
import { SyncEngine } from './engine.ts';
import { InMemoryStore } from './store.ts';
import { fakeTransport, newId, snap, type Script } from './test-fixtures.ts';
const LIM = { push: 20, pull: 50 };
function emptyPull(after: number, over: Record<string, unknown> = {}) {
  return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 0, limits: LIM, ...over } };
}
function mkKb(over: Partial<LocalKb> = {}): LocalKb {
  return {
    id: newId(), title: '知识库', description: '', icon: null, sortOrder: 1024, pinned: false,
    createdAt: 1, updatedAt: 10, deletedAt: null, serverRev: 0, dirty: true, localEditSeq: 1, neverSynced: true, ...over,
  };
}
function mkDoc(kbId: string, over: Partial<LocalDoc> = {}): LocalDoc {
  return {
    id: newId(), kbId, parentId: null, title: '文档', content: '正文', icon: null, sortOrder: 1024, pinned: false,
    createdAt: 1, clientCreatedAt: 1, updatedAt: 10, deletedAt: null, conflictOf: null, attachmentIds: [], serverRev: 0,
    dirty: true, localEditSeq: 1, neverSynced: true, ...over,
  };
}
function docPayloadOf(doc: LocalDoc): DocPutPayload {
  return {
    kbId: doc.kbId, parentId: doc.parentId, title: doc.title, content: doc.content, icon: doc.icon,
    sortOrder: doc.sortOrder, pinned: doc.pinned, createdAt: doc.clientCreatedAt, deletedAt: doc.deletedAt,
    conflictOf: doc.conflictOf, attachmentIds: [...doc.attachmentIds],
  };
}
function kbSnapOf(kb: LocalKb, over: Partial<KbSnapshot> = {}): KbSnapshot {
  return {
    id: kb.id, title: kb.title, description: kb.description, icon: kb.icon, sortOrder: kb.sortOrder, pinned: kb.pinned,
    createdAt: kb.createdAt, updatedAt: kb.updatedAt, deletedAt: kb.deletedAt, rev: 1, ...over,
  };
}
function docSnapOf(doc: LocalDoc, over: Partial<DocSnapshot> = {}): DocSnapshot {
  return {
    id: doc.id, kbId: doc.kbId, parentId: doc.parentId, title: doc.title, content: doc.content, icon: doc.icon,
    sortOrder: doc.sortOrder, pinned: doc.pinned, createdAt: doc.createdAt, clientCreatedAt: doc.clientCreatedAt,
    updatedAt: doc.updatedAt, deletedAt: doc.deletedAt, conflictOf: doc.conflictOf,
    attachmentIds: [...doc.attachmentIds], rev: 1, ...over,
  };
}
function docDeletePending(doc: LocalDoc): DocPendingMutation {
  return {
    mutationId: newId(), entityType: 'doc', entityId: doc.id, baseRev: doc.serverRev, editSeq: doc.localEditSeq,
    kind: 'delete', payload: docPayloadOf(doc), createdAt: 1,
  };
}
function kbDeletePending(kb: LocalKb): DocPendingMutation {
  return {
    mutationId: newId(), entityType: 'kb', entityId: kb.id, baseRev: kb.serverRev, editSeq: kb.localEditSeq, kind: 'delete',
    payload: {
      title: kb.title, description: kb.description, icon: kb.icon, sortOrder: kb.sortOrder,
      pinned: kb.pinned, createdAt: kb.createdAt, deletedAt: kb.deletedAt,
    },
    createdAt: 1,
  };
}
function setup(script: Script = {}, store = new InMemoryStore(), init: { cursor?: number; docsDone?: boolean } = {}) {
  const notices: SyncNotice[] = [];
  const { transport, calls } = fakeTransport(script);
  let now = 1_766_100_000_000;
  store.putMeta({ ...store.getMeta(), cursor: init.cursor ?? 5 });
  if (init.docsDone ?? true) store.putLocalMeta(DOCS_SNAPSHOT_DONE, '1');
  const engine = new SyncEngine({
    store, docsStore: store, transport, deviceId: 'dev-docs-01', now: () => now, newId,
    onNotice: (n) => notices.push(n),
    ...(script.onMissingAttachments ? { onMissingAttachments: script.onMissingAttachments } : {}),
  });
  return { engine, store, calls, notices, setNow: (t: number) => (now = t) };
}
function retryAll(mutations: Array<{ mutationId: string }>) {
  return {
    status: 200,
    body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'retry' as const })), cursor: 0, limits: LIM },
  };
}

describe('SyncEngine 文档域：出站顺序、重量预算与待发复用', () => {
  it('出站顺序：dirty kb → dirty docs（updated_at 升序）→ 卡片 → setting；声明全部四种实体', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: true, updatedAt: 50 });
    const dLate = mkDoc(kb.id, { updatedAt: 200, title: '后', content: '' });
    const dEarly = mkDoc(kb.id, { updatedAt: 100, title: '先', content: '' });
    store.putKb(kb);
    store.putDoc(dLate);
    store.putDoc(dEarly);
    store.putNote({
      id: 'n-1', content: '卡片', createdAt: 1, clientCreatedAt: 1, updatedAt: 10, pinned: false,
      deletedAt: null, conflictOf: null, attachmentIds: [], serverRev: 0, dirty: true, localEditSeq: 1, neverSynced: true,
    });
    store.putSetting({ value: { theme: 'dark' }, serverRev: 0, dirty: true, localEditSeq: 1, pending: null });
    const { engine, calls } = setup({ onPush: retryAll }, store);
    await engine.syncOnce();
    const first = calls.pushBodies[0]!;
    expect(first.map((m) => m.type)).toEqual(['kb.put', 'doc.put', 'doc.put', 'note.put', 'setting.put']);
    const docs = first.filter((m) => m.type === 'doc.put');
    expect(docs.map((m) => (m.type === 'doc.put' ? m.payload.title : ''))).toEqual(['先', '后']);
    expect(calls.syncEntities[0]).toEqual(['note', 'setting', 'kb', 'doc']);
  });
  it('删除待发顺序：note.delete → doc.delete → kb.delete 栅栏 → dirty kb → dirty doc → dirty note', async () => {
    const store = new InMemoryStore();
    const kb = mkKb();
    const doc = mkDoc(kb.id);
    store.putPending({
      mutationId: newId(), noteId: 'n-del', baseRev: 1, editSeq: 2, kind: 'delete',
      payload: { content: '', createdAt: 1, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] }, createdAt: 1,
    });
    store.putDocPending(docDeletePending(doc));
    store.putDocPending(kbDeletePending(kb));
    const kbNew = mkKb();
    store.putKb(kbNew);
    store.putDoc(mkDoc(kbNew.id));
    store.putNote({
      id: 'n-new', content: 'x', createdAt: 1, clientCreatedAt: 1, updatedAt: 10, pinned: false,
      deletedAt: null, conflictOf: null, attachmentIds: [], serverRev: 0, dirty: true, localEditSeq: 1, neverSynced: true,
    });
    const { engine, calls } = setup({ onPush: retryAll }, store);
    await engine.syncOnce();
    expect(calls.pushBodies[0]!.map((m) => m.type)).toEqual(['note.delete', 'doc.delete', 'kb.delete', 'kb.put', 'doc.put', 'note.put']);
  });
  it('文档重量预算 ≤200k：超预算的文档留到下一批；重试复用同一 mutationId', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    store.putKb(kb);
    const d1 = mkDoc(kb.id, { content: 'a'.repeat(90_000), title: '甲', updatedAt: 1 });
    const d2 = mkDoc(kb.id, { content: 'b'.repeat(90_000), title: '乙', updatedAt: 2 });
    const d3 = mkDoc(kb.id, { content: 'c'.repeat(30_000), title: '丙', updatedAt: 3 });
    for (const d of [d1, d2, d3]) store.putDoc(d);
    const { engine, calls } = setup({ onPush: retryAll }, store);
    await engine.syncOnce();
    const first = calls.pushBodies[0]!.filter((m) => m.type === 'doc.put');
    expect(first.map((m) => (m.type === 'doc.put' ? m.docId : ''))).toEqual([d1.id, d2.id]);
    expect(store.getDocPending(d3.id)).toBeNull();
    const m1 = first[0]!.mutationId;
    await engine.syncOnce();
    const second = calls.pushBodies[1]!.filter((m) => m.type === 'doc.put');
    expect(second[0]!.mutationId).toBe(m1);
    expect(second.map((m) => (m.type === 'doc.put' ? m.docId : ''))).toEqual([d1.id, d2.id]);
  });
  it('大文档（重量超过单批预算一半）单独成批：不拼知识库/卡片/设置', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: true });
    store.putKb(kb);
    const big = mkDoc(kb.id, { content: '大'.repeat(99_999), title: '大文档' });
    store.putDoc(big);
    store.putNote({
      id: 'n-1', content: '卡片', createdAt: 1, clientCreatedAt: 1, updatedAt: 10, pinned: false,
      deletedAt: null, conflictOf: null, attachmentIds: [], serverRev: 0, dirty: true, localEditSeq: 1, neverSynced: true,
    });
    store.putSetting({ value: { a: 1 }, serverRev: 0, dirty: true, localEditSeq: 1, pending: null });
    const { engine, calls } = setup({ onPush: retryAll }, store);
    await engine.syncOnce();
    expect(calls.pushBodies[0]!.map((m) => m.type)).toEqual(['doc.put']);
  });
});

describe('SyncEngine 文档域：doc.put 回执', () => {
  it('applied → 落地服务端快照并清待发；duplicate 同；push 期间本地又编辑 → 保留本地并推进 serverRev 后重推', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    store.putKb(kb);
    const doc = mkDoc(kb.id, { title: '本地标题' });
    store.putDoc(doc);
    const firstSnap = docSnapOf(doc, { title: '服务端标题', rev: 1 });
    const { engine, calls } = setup(
      {
        onPush(mutations) {
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'applied' as const, doc: firstSnap }) as PushResult), cursor: 0, limits: LIM } };
        },
      },
      store,
    );
    const s = await engine.syncOnce();
    expect(s).toMatchObject({ pushed: 1, conflicts: 0, needsRetry: false, remainingDirty: 0 });
    expect(store.getDoc(doc.id)).toMatchObject({ title: '服务端标题', serverRev: 1, dirty: false });
    expect(store.getDocPending(doc.id)).toBeNull();
    void calls;
    // localNewer：push 等待响应期间本地又编辑
    const store2 = new InMemoryStore();
    store2.putKb(kb);
    const doc2 = mkDoc(kb.id, { title: '第一版' });
    store2.putDoc(doc2);
    let call = 0;
    const { engine: e2, calls: c2, notices: n2 } = setup(
      {
        onPush(mutations) {
          call += 1;
          const cur = store2.getDoc(doc2.id)!;
          if (call === 1) {
            store2.putDoc({ ...cur, title: '本地又改了', localEditSeq: 2, dirty: true, updatedAt: 20 });
            return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'applied' as const, doc: docSnapOf(doc2, { title: '服务端第一版', rev: 1 }) })), cursor: 0, limits: LIM } };
          }
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'applied' as const, doc: docSnapOf(cur, { title: '本地又改了', rev: 2 }) })), cursor: 0, limits: LIM } };
        },
      },
      store2,
    );
    const s2 = await e2.syncOnce();
    expect(s2).toMatchObject({ pushed: 2, needsRetry: false, remainingDirty: 0 });
    expect(store2.getDoc(doc2.id)).toMatchObject({ title: '本地又改了', serverRev: 2, dirty: false });
    const second = c2.pushBodies[1]!.find((m) => m.type === 'doc.put');
    expect(second).toMatchObject({ baseRev: 1, payload: { title: '本地又改了' } });
    void n2;
  });
  it('missing → 触发附件补齐并用同一 mutationId 重推；补齐后 applied', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    store.putKb(kb);
    const doc = mkDoc(kb.id, { attachmentIds: ['att-1'] });
    store.putDoc(doc);
    let call = 0;
    const missingSeen: string[][] = [];
    const { engine, calls } = setup(
      {
        onPush(mutations) {
          call += 1;
          if (call === 1) {
            return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'missing' as const, missing: ['att-1'] })), cursor: 0, limits: LIM } };
          }
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'applied' as const, doc: docSnapOf(doc, { rev: 1 }) })), cursor: 0, limits: LIM } };
        },
        onMissingAttachments(ids) {
          missingSeen.push(ids);
          return true;
        },
      },
      store,
    );
    const s = await engine.syncOnce();
    expect(missingSeen).toEqual([['att-1']]);
    expect(s).toMatchObject({ needsRetry: false, remainingDirty: 0 });
    expect(calls.pushBodies[0]![0]!.mutationId).toBe(calls.pushBodies[1]![0]!.mutationId);
    expect(store.getDoc(doc.id)).toMatchObject({ serverRev: 1, dirty: false });
  });
  it('conflict → 原文档取远端快照、副本干净落地并通知；localNewer 时原文档保留 dirty 并推进 serverRev', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    store.putKb(kb);
    const doc = mkDoc(kb.id, { serverRev: 2, neverSynced: false, title: '本地', content: '本地正文' });
    store.putDoc(doc);
    const remote = docSnapOf(doc, { title: '远端', content: '远端正文', rev: 5 });
    const copy = docSnapOf(doc, { id: 'copy-1', title: '本地（冲突副本）', content: '本地正文', rev: 1, conflictOf: doc.id });
    const { engine, notices } = setup(
      {
        onPush(mutations) {
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'conflict' as const, doc: remote, conflictCopy: copy })), cursor: 0, limits: LIM } };
        },
      },
      store,
    );
    const s = await engine.syncOnce();
    expect(s).toMatchObject({ conflicts: 1, needsRetry: false, remainingDirty: 0 });
    expect(store.getDoc(doc.id)).toMatchObject({ title: '远端', content: '远端正文', serverRev: 5, dirty: false });
    expect(store.getDoc('copy-1')).toMatchObject({ content: '本地正文', conflictOf: doc.id, dirty: false, serverRev: 1 });
    expect(store.getDocPending(doc.id)).toBeNull();
    expect(notices).toContainEqual({ type: 'docConflict', docId: doc.id, copyId: 'copy-1' });
    // localNewer
    const store2 = new InMemoryStore();
    store2.putKb(kb);
    const doc2 = mkDoc(kb.id, { serverRev: 2, neverSynced: false, title: '本地' });
    store2.putDoc(doc2);
    let call = 0;
    const { engine: e2, notices: n2 } = setup(
      {
        onPush(mutations) {
          call += 1;
          if (call === 1) {
            store2.putDoc({ ...store2.getDoc(doc2.id)!, title: '又改了', localEditSeq: 2, dirty: true, updatedAt: 30 });
            const remote2 = docSnapOf(doc2, { title: '远端', rev: 5 });
            return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'conflict' as const, doc: remote2, conflictCopy: copy })), cursor: 0, limits: LIM } };
          }
          return retryAll(mutations as Array<{ mutationId: string }>);
        },
      },
      store2,
    );
    const s2 = await e2.syncOnce();
    expect(s2.conflicts).toBe(1);
    expect(store2.getDoc(doc2.id)).toMatchObject({ title: '又改了', serverRev: 5, dirty: true, localEditSeq: 2 });
    expect(store2.getDoc('copy-1')).toMatchObject({ content: '本地正文', dirty: false });
    expect(n2).toContainEqual({ type: 'docConflict', docId: doc2.id, copyId: 'copy-1' });
  });
  it('gone：原文档删除，冲突副本落地（本地更新并入副本继续 dirty）并通知 docGone', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    store.putKb(kb);
    const doc = mkDoc(kb.id, { serverRev: 1, neverSynced: false, content: '离线新内容' });
    store.putDoc(doc);
    const copy = docSnapOf(doc, { id: 'copy-g', content: '离线新内容', rev: 1, conflictOf: doc.id });
    const { engine, notices } = setup(
      {
        onPush(mutations) {
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'gone' as const, doc: null, conflictCopy: copy })), cursor: 0, limits: LIM } };
        },
      },
      store,
    );
    const s = await engine.syncOnce();
    expect(s.conflicts).toBe(1);
    expect(store.getDoc(doc.id)).toBeNull();
    expect(store.getDoc('copy-g')).toMatchObject({ content: '离线新内容', dirty: false, serverRev: 1 });
    expect(notices).toContainEqual({ type: 'docGone', docId: doc.id, copyId: 'copy-g' });
  });
  it('invalid：清待发、保留本地内容并屏蔽，后续同步不再推送；再次编辑（localEditSeq 变化）才解除', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    store.putKb(kb);
    const doc = mkDoc(kb.id, { title: '非法内容' });
    store.putDoc(doc);
    const { engine, calls, notices } = setup(
      {
        onPush(mutations) {
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'invalid' as const, reason: 'payload.title: 太长' })), cursor: 0, limits: LIM } };
        },
      },
      store,
    );
    const s = await engine.syncOnce();
    expect(s).toMatchObject({ pushed: 0, needsRetry: false, remainingDirty: 1 });
    expect(store.getDoc(doc.id)).toMatchObject({ title: '非法内容', dirty: true });
    expect(store.getDocPending(doc.id)).toBeNull();
    expect(notices).toContainEqual({ type: 'docInvalid', docId: doc.id, reason: 'payload.title: 太长' });
    expect(calls.pushBodies).toHaveLength(1);
    await engine.syncOnce();
    expect(calls.pushBodies).toHaveLength(1);
  });
});

describe('SyncEngine 文档域：doc.delete / kb.put / kb.delete 回执', () => {
  it('doc.delete：applied 清本地与待发；conflict 用 r.doc 恢复并通知 docRestored；invalid 按 payload 恢复并保留待发屏蔽', async () => {
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    const s1 = new InMemoryStore();
    s1.putKb(kb);
    const d1 = mkDoc(kb.id, { serverRev: 1, dirty: false, neverSynced: false });
    s1.putDoc(d1);
    s1.putDocPending(docDeletePending(d1));
    const r1 = setup(
      {
        onPush(mutations) {
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'applied' as const, doc: null })), cursor: 0, limits: LIM } };
        },
      },
      s1,
    );
    const sum1 = await r1.engine.syncOnce();
    expect(sum1).toMatchObject({ pushed: 1, remainingDirty: 0 });
    expect(s1.getDoc(d1.id)).toBeNull();
    expect(s1.getDocPending(d1.id)).toBeNull();
    const s2 = new InMemoryStore();
    s2.putKb(kb);
    const d2 = mkDoc(kb.id, { serverRev: 1, dirty: false, neverSynced: false, title: '原文档' });
    s2.putDoc(d2);
    s2.putDocPending(docDeletePending(d2));
    const restored = docSnapOf(d2, { rev: 3, title: '远端仍在' });
    const r2 = setup(
      {
        onPush(mutations) {
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'conflict' as const, doc: restored })), cursor: 0, limits: LIM } };
        },
      },
      s2,
    );
    const sum2 = await r2.engine.syncOnce();
    expect(sum2.conflicts).toBe(1);
    expect(s2.getDoc(d2.id)).toMatchObject({ title: '远端仍在', serverRev: 3, dirty: false });
    expect(s2.getDocPending(d2.id)).toBeNull();
    expect(r2.notices).toContainEqual({ type: 'docRestored', docId: d2.id });
    const s3 = new InMemoryStore();
    s3.putKb(kb);
    const d3 = mkDoc(kb.id, { serverRev: 2, dirty: false, neverSynced: false, content: '快照内容' });
    s3.putDoc(d3);
    s3.putDocPending(docDeletePending(d3));
    const r3 = setup(
      {
        onPush(mutations) {
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'invalid' as const, reason: 'unknown type' })), cursor: 0, limits: LIM } };
        },
      },
      s3,
    );
    const sum3 = await r3.engine.syncOnce();
    expect(sum3.needsRetry).toBe(false);
    expect(s3.getDoc(d3.id)).toMatchObject({ content: '快照内容', serverRev: 2, dirty: false });
    expect(s3.getDocPending(d3.id)).not.toBeNull();
    expect(r3.calls.pushBodies).toHaveLength(1);
    await r3.engine.syncOnce();
    expect(r3.calls.pushBodies).toHaveLength(1);
    expect(r3.notices.some((n) => n.type === 'docInvalid')).toBe(true);
  });
  it('kb.put conflict 以远端为准并通知 kbConflict；kb.delete conflict 恢复 kb 通知 kbRestored；invalid 恢复并保留待发', async () => {
    const kb = mkKb({ dirty: true, serverRev: 1, neverSynced: false, title: '本地改名' });
    const store = new InMemoryStore();
    store.putKb(kb);
    const { engine, notices } = setup(
      {
        onPush(mutations) {
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'conflict' as const, kb: kbSnapOf(kb, { title: '远端名称', rev: 3 }) })), cursor: 0, limits: LIM } };
        },
      },
      store,
    );
    const s = await engine.syncOnce();
    expect(s.conflicts).toBe(1);
    expect(store.getKb(kb.id)).toMatchObject({ title: '远端名称', serverRev: 3, dirty: false });
    expect(notices).toContainEqual({ type: 'kbConflict', kbId: kb.id });
    // kb.delete conflict
    const store2 = new InMemoryStore();
    const kb2 = mkKb({ dirty: false, serverRev: 2, neverSynced: false, title: '库' });
    store2.putKb(kb2);
    store2.putDocPending(kbDeletePending(kb2));
    const r2 = setup(
      {
        onPush(mutations) {
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'conflict' as const, kb: kbSnapOf(kb2, { rev: 2 }) })), cursor: 0, limits: LIM } };
        },
      },
      store2,
    );
    const s2 = await r2.engine.syncOnce();
    expect(s2.conflicts).toBe(1);
    expect(store2.getKb(kb2.id)).toMatchObject({ title: '库', serverRev: 2 });
    expect(store2.getDocPending(kb2.id)).toBeNull();
    expect(r2.notices).toContainEqual({ type: 'kbRestored', kbId: kb2.id });
    // kb.delete invalid → 按 payload 恢复并保留待发屏蔽
    const store3 = new InMemoryStore();
    const kb3 = mkKb({ dirty: false, serverRev: 2, neverSynced: false, title: '待删库' });
    store3.putKb(kb3);
    store3.putDocPending(kbDeletePending(kb3));
    const r3 = setup(
      {
        onPush(mutations) {
          return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'invalid' as const, reason: 'unsupported' })), cursor: 0, limits: LIM } };
        },
      },
      store3,
    );
    await r3.engine.syncOnce();
    expect(store3.getKb(kb3.id)).toMatchObject({ title: '待删库', serverRev: 2 });
    expect(store3.getDocPending(kb3.id)).not.toBeNull();
    expect(r3.notices).toContainEqual({ type: 'kbInvalid', kbId: kb3.id });
    await r3.engine.syncOnce();
    expect(r3.calls.pushBodies).toHaveLength(1);
  });
});

describe('SyncEngine 文档域：pull 与 kb.delete 广播', () => {
  it('pull：kb/doc 快照 upsert；本地 dirty 不覆盖；op=delete 物理删除 clean 文档', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false, title: '旧名' });
    store.putKb(kb);
    const dirty = mkDoc(kb.id, { content: '本地未同步', dirty: true, serverRev: 1, neverSynced: false, localEditSeq: 2 });
    const clean = mkDoc(kb.id, { content: '旧正文', dirty: false, serverRev: 1, neverSynced: false });
    const gone = mkDoc(kb.id, { dirty: false, serverRev: 1, neverSynced: false });
    for (const d of [dirty, clean, gone]) store.putDoc(d);
    let pushSaw: { content: string; dirty: boolean } | null = null;
    const { engine, calls } = setup(
      {
        onPush(mutations) {
          const cur = store.getDoc(dirty.id)!;
          pushSaw = { content: cur.content, dirty: cur.dirty };
          return {
            status: 200,
            body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'applied' as const, doc: docSnapOf(cur, { content: cur.content, rev: 10 }) })), cursor: 0, limits: LIM },
          };
        },
        onPull() {
          return {
            status: 200,
            body: {
              changes: [
                { seq: 6, entityType: 'kb', entityId: kb.id, op: 'upsert', rev: 2, kb: kbSnapOf(kb, { title: '新名', rev: 2 }) },
                { seq: 7, entityType: 'doc', entityId: clean.id, op: 'upsert', rev: 2, doc: docSnapOf(clean, { content: '远端新正文', rev: 2 }) },
                { seq: 8, entityType: 'doc', entityId: dirty.id, op: 'upsert', rev: 9, doc: docSnapOf(dirty, { content: '远端覆盖尝试', rev: 9 }) },
                { seq: 9, entityType: 'doc', entityId: gone.id, op: 'delete', rev: 4 },
              ],
              nextCursor: 9,
              hasMore: false,
              minCursor: 0,
              limits: LIM,
            },
          };
        },
      },
      store,
    );
    const s = await engine.syncOnce();
    expect(pushSaw).toEqual({ content: '本地未同步', dirty: true });
    expect(s).toMatchObject({ needsRetry: false, remainingDirty: 0 });
    expect(store.getKb(kb.id)).toMatchObject({ title: '新名', serverRev: 2, dirty: false });
    expect(store.getDoc(clean.id)).toMatchObject({ content: '远端新正文', serverRev: 2, dirty: false });
    expect(store.getDoc(dirty.id)).toMatchObject({ content: '本地未同步', serverRev: 10, dirty: false });
    expect(store.getDoc(gone.id)).toBeNull();
    expect(store.getMeta().cursor).toBe(9);
    expect(calls.syncEntities[0]).toEqual(['note', 'setting', 'kb', 'doc']);
  });
  it('kb.delete 广播：clean 文档随库清除；本地 dirty 文档挂到「已恢复的文档」知识库并重推（baseRev=0）', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    store.putKb(kb);
    const c1 = mkDoc(kb.id, { dirty: false, serverRev: 1, neverSynced: false });
    const d1 = mkDoc(kb.id, { dirty: true, serverRev: 1, neverSynced: false, content: '离线内容' });
    store.putDoc(c1);
    store.putDoc(d1);
    const { engine, calls, notices } = setup(
      {
        onPush: retryAll,
        onPull() {
          return {
            status: 200,
            body: {
              changes: [{ seq: 6, entityType: 'kb', entityId: kb.id, op: 'delete', rev: 2 }],
              nextCursor: 6,
              hasMore: false,
              minCursor: 0,
              limits: LIM,
            },
          };
        },
      },
      store,
    );
    await engine.syncOnce();
    expect(store.getKb(kb.id)).toBeNull();
    expect(store.getDoc(c1.id)).toBeNull();
    expect(store.getDoc(d1.id)).toBeNull();
    const moved = store.listDocs().find((d) => d.content === '离线内容')!;
    expect(moved.id).not.toBe(d1.id);
    expect(moved).toMatchObject({ kbId: expect.not.stringMatching(kb.id), content: '离线内容', serverRev: 0, dirty: true });
    const newKb = store.getKb(moved.kbId)!;
    expect(newKb).toMatchObject({ title: '已恢复的文档', dirty: true, serverRev: 0 });
    expect(notices).toContainEqual({ type: 'docsRecovered', kbId: newKb.id });
    await engine.syncOnce();
    const pushed = calls.pushBodies[1]!;
    expect(pushed.map((m) => m.type)).toEqual(['kb.put', 'doc.put']);
    expect(pushed[0]).toMatchObject({ kbId: newKb.id, baseRev: 0 });
    expect(pushed[1]).toMatchObject({ docId: moved.id, baseRev: 0, payload: { kbId: newKb.id, content: '离线内容' } });
  });
});

describe('SyncEngine 文档域：一次性文档快照、中断续跑与重置', () => {
  function docPage(over: Partial<SnapshotResponse> = {}): SnapshotResponse {
    return {
      notes: [], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 0, limits: LIM,
      knowledgeBases: [], docs: [], kbNextAfter: null, docsNextAfter: null, hasMoreKb: false, hasMoreDocs: false,
      ...over,
    };
  }
  it('新设备 cursor=0：先文档快照（分页）再卡片快照，游标取两者首值 snapshotCursor 的较小值', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    const d1 = mkDoc(kb.id, { dirty: false, serverRev: 1, neverSynced: false });
    const d2 = mkDoc(kb.id, { dirty: false, serverRev: 1, neverSynced: false });
    const { engine, calls } = setup(
      {
        onSnapshot(_after, _limit, _call, opts) {
          if (opts?.entities?.includes('doc')) {
            if (!opts.docsAfter) {
              return { status: 200, body: docPage({ knowledgeBases: [kbSnapOf(kb)], docs: [docSnapOf(d1)], hasMoreDocs: true, docsNextAfter: d1.id, snapshotCursor: 10 }) };
            }
            return { status: 200, body: docPage({ docs: [docSnapOf(d2)], snapshotCursor: 12 }) };
          }
          return { status: 200, body: { notes: [snap('n1')], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 15, limits: LIM } };
        },
      },
      store,
      { cursor: 0, docsDone: false },
    );
    const s = await engine.syncOnce();
    expect(s).toMatchObject({ needsRetry: false });
    expect(store.getKb(kb.id)).toMatchObject({ title: '知识库', serverRev: 1 });
    expect(store.getDoc(d1.id)).toMatchObject({ serverRev: 1, dirty: false });
    expect(store.getDoc(d2.id)).toMatchObject({ serverRev: 1, dirty: false });
    expect(store.getNote('n1')).not.toBeNull();
    expect(store.getMeta().cursor).toBe(10);
    expect(store.getLocalMeta(DOCS_SNAPSHOT_DONE)).toBe('1');
    expect(store.getLocalMeta(DOCS_SNAPSHOT_CURSOR)).toBe('10');
    expect(calls.snapshotOpts[0]).toEqual({ entities: ['kb', 'doc'], kbAfter: null, docsAfter: null });
    expect(calls.snapshotOpts[1]).toEqual({ entities: ['kb', 'doc'], kbAfter: null, docsAfter: d1.id });
    expect(calls.snapshotOpts[2]).toBeUndefined();
  });
  it('快照翻页中断：保留 kb/docs 游标与首值 snapshotCursor，下次 syncOnce 从断点续跑；完成后写 done', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    const d1 = mkDoc(kb.id, { dirty: false, serverRev: 1, neverSynced: false });
    const d2 = mkDoc(kb.id, { dirty: false, serverRev: 1, neverSynced: false });
    let failOnce = true;
    const { engine, calls } = setup(
      {
        onSnapshot(_after, _limit, _call, opts) {
          if (opts?.entities?.includes('doc')) {
            if (!opts.docsAfter) {
              return { status: 200, body: docPage({ knowledgeBases: [kbSnapOf(kb)], docs: [docSnapOf(d1)], hasMoreDocs: true, docsNextAfter: d1.id, snapshotCursor: 10 }) };
            }
            if (failOnce) {
              failOnce = false;
              return { status: 500, body: { error: 'server_error', message: 'boom' } };
            }
            return { status: 200, body: docPage({ docs: [docSnapOf(d2)], snapshotCursor: 12 }) };
          }
          return { status: 200, body: { notes: [], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 15, limits: LIM } };
        },
      },
      store,
      { cursor: 0, docsDone: false },
    );
    const s1 = await engine.syncOnce();
    expect(s1).toMatchObject({ needsRetry: true, interrupted: 'snapshot' });
    expect(store.getDoc(d1.id)).not.toBeNull();
    expect(store.getDoc(d2.id)).toBeNull();
    expect(store.getLocalMeta(DOCS_SNAPSHOT_DONE)).toBeNull();
    expect(store.getLocalMeta(DOCS_SNAPSHOT_DOCS_AFTER)).toBe(d1.id);
    expect(store.getLocalMeta(DOCS_SNAPSHOT_CURSOR)).toBe('10');
    const s2 = await engine.syncOnce();
    expect(s2).toMatchObject({ needsRetry: false });
    expect(store.getDoc(d2.id)).not.toBeNull();
    expect(store.getLocalMeta(DOCS_SNAPSHOT_DONE)).toBe('1');
    expect(store.getMeta().cursor).toBe(10);
    const docCalls = calls.snapshotOpts.filter((o) => o?.entities?.includes('doc'));
    expect(docCalls.map((o) => o?.docsAfter)).toEqual([null, d1.id, d1.id]);
  });
  it('文档快照不覆盖本地 dirty 文档', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    const localDirty = mkDoc(kb.id, { content: '本地草稿', dirty: true, localEditSeq: 3, serverRev: 1, neverSynced: false });
    store.putDoc(localDirty);
    const { engine } = setup(
      {
        onPush: retryAll,
        onSnapshot(_after, _limit, _call, opts) {
          if (opts?.entities?.includes('doc')) {
            return { status: 200, body: docPage({ knowledgeBases: [kbSnapOf(kb)], docs: [docSnapOf(localDirty, { content: '远端版本', rev: 9 })], snapshotCursor: 3 }) };
          }
          return { status: 200, body: { notes: [], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 3, limits: LIM } };
        },
      },
      store,
      { cursor: 0, docsDone: false },
    );
    await engine.syncOnce();
    expect(store.getDoc(localDirty.id)).toMatchObject({ content: '本地草稿', dirty: true, serverRev: 1, localEditSeq: 3 });
  });
  it('旧客户端升级（cursor>0 且缺 docs_snapshot_done）：先补一次文档快照，游标保持原增量位置', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    const d1 = mkDoc(kb.id, { dirty: false, serverRev: 1, neverSynced: false });
    const { engine, calls } = setup(
      {
        onPull(after) {
          return emptyPull(after);
        },
        onSnapshot(_after, _limit, _call, opts) {
          if (opts?.entities?.includes('doc')) {
            return { status: 200, body: docPage({ knowledgeBases: [kbSnapOf(kb)], docs: [docSnapOf(d1)], snapshotCursor: 9 }) };
          }
          return { status: 200, body: { notes: [], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 9, limits: LIM } };
        },
      },
      store,
      { cursor: 7, docsDone: false },
    );
    const s = await engine.syncOnce();
    expect(s).toMatchObject({ needsRetry: false });
    expect(store.getKb(kb.id)).not.toBeNull();
    expect(store.getDoc(d1.id)).not.toBeNull();
    expect(store.getLocalMeta(DOCS_SNAPSHOT_DONE)).toBe('1');
    expect(store.getMeta().cursor).toBe(7);
    expect(calls.snapshotOpts[0]?.entities).toEqual(['kb', 'doc']);
    expect(calls.snapshotOpts).toHaveLength(1);
  });
  it('pull reset（minCursor 推进）：清空本地文档与快照标记，随后重建文档快照', async () => {
    const store = new InMemoryStore();
    const kb = mkKb({ dirty: false, serverRev: 1, neverSynced: false });
    const d1 = mkDoc(kb.id, { dirty: false, serverRev: 1, neverSynced: false });
    store.putKb(kb);
    store.putDoc(d1);
    const { engine, calls } = setup(
      {
        onPull() {
          return { status: 200, body: { changes: [], nextCursor: 5, hasMore: false, minCursor: 9, reset: true, limits: LIM } };
        },
        onSnapshot(_after, _limit, _call, opts) {
          if (opts?.entities?.includes('doc')) {
            return { status: 200, body: docPage({ snapshotCursor: 8 }) };
          }
          return { status: 200, body: { notes: [], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 8, limits: LIM } };
        },
      },
      store,
    );
    const s = await engine.syncOnce();
    expect(s).toMatchObject({ reset: true, needsRetry: false });
    expect(store.listKbs()).toHaveLength(0);
    expect(store.listDocs()).toHaveLength(0);
    expect(store.getLocalMeta(DOCS_SNAPSHOT_DONE)).toBe('1');
    expect(store.getMeta().cursor).toBe(8);
    expect(calls.snapshotOpts.some((o) => o?.entities?.includes('doc'))).toBe(true);
  });
});
