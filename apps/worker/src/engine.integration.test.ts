/** 端到端：真实 Worker 应用 + 内存 D1/R2 + @note/sync 引擎（两台设备） */
import { describe, expect, it } from 'vitest';
import { SyncEngine, InMemoryStore, type LocalDoc, type LocalKb, type SyncNotice, type SyncTransport } from '@note/sync';
import { uuidv7 } from '@note/core';
import { login, makeHarness, PNG_BYTES, setupOwner } from './test/harness.ts';
import { rawGet } from './test/node-d1.ts';
import { sha256Hex } from './util.ts';
import type { DocPutPayload, PushResult, SnapshotResponse, SyncResponse } from '@note/core';

function transportFor(h: Awaited<ReturnType<typeof makeHarness>>, token: string): SyncTransport {
  const req = async (path: string, init: RequestInit = {}) => {
    const res = await h.request(path, { ...init, token });
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    return { status: res.status, body };
  };
  return {
    async sync(deviceId, mutations, after, limit, entities) {
      return (await req('/api/v1/sync', {
        method: 'POST',
        body: JSON.stringify({ deviceId, after, limit, mutations, ...(entities ? { entities } : {}) }),
      })) as {
        status: number;
        body: SyncResponse | { error: string; message: string };
      };
    },
    async snapshot(after, limit, opts) {
      const q = new URLSearchParams({ limit: String(limit) });
      if (after !== null) q.set('after', after);
      if (opts?.entities) q.set('entities', opts.entities.join(','));
      if (opts?.kbAfter) q.set('kbAfter', opts.kbAfter);
      if (opts?.docsAfter) q.set('docsAfter', opts.docsAfter);
      return (await req(`/api/v1/sync/snapshot?${q.toString()}`)) as {
        status: number;
        body: SnapshotResponse | { error: string; message: string };
      };
    },
  };
}

describe('SyncEngine × Worker 端到端（两台设备）', () => {
  it('A 新建 → B 拉取；双方改不同行自动合并；同段冲突生成副本且两端最终一致', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-mac-0001');
    const b = await login(h, 'dev-web-0002');
    const storeA = new InMemoryStore();
    const storeB = new InMemoryStore();
    const engineA = new SyncEngine({ store: storeA, transport: transportFor(h, a.token), deviceId: a.deviceId, newId: () => uuidv7(), now: () => Date.now() });
    const engineB = new SyncEngine({ store: storeB, transport: transportFor(h, b.token), deviceId: b.deviceId, newId: () => uuidv7(), now: () => Date.now() });

    // A 新建并同步
    const n = engineA.createNote({ content: '第一行\n第二行\n第三行第四行\n' });
    const sa = await engineA.syncOnce();
    expect(sa).toMatchObject({ pushed: 1, remainingDirty: 0, needsRetry: false });
    expect(storeA.getNote(n.id)).toMatchObject({ serverRev: 1, dirty: false });

    // B 拉取
    const sb = await engineB.syncOnce();
    expect(sb.pulled).toBe(1);
    expect(storeB.getNote(n.id)).toMatchObject({ content: '第一行\n第二行\n第三行第四行\n', serverRev: 1, dirty: false });

    // 双方离线编辑不同行
    engineA.editNote(n.id, { content: '第一行\n第二行\n第三行第四行（A 编辑）\n' });
    engineB.editNote(n.id, { content: '第一行（B 编辑）\n第二行\n第三行第四行\n' });
    await engineA.syncOnce();
    const sb2 = await engineB.syncOnce();
    expect(sb2).toMatchObject({ conflicts: 0, remainingDirty: 0 });
    expect(storeB.getNote(n.id)).toMatchObject({
      content: '第一行（B 编辑）\n第二行\n第三行第四行（A 编辑）\n',
      serverRev: 3,
      dirty: false,
    });
    await engineA.syncOnce();
    expect(storeA.getNote(n.id)).toMatchObject({ content: '第一行（B 编辑）\n第二行\n第三行第四行（A 编辑）\n', serverRev: 3 });

    // 双方离线编辑同一行 → 冲突
    engineA.editNote(n.id, { content: 'A 的整段改写' });
    engineB.editNote(n.id, { content: 'B 的整段改写' });
    await engineA.syncOnce(); // A → rev4
    const noticesB: string[] = [];
    const conflictRun = await engineB.syncOnce(); // B 基于 rev3 推 → conflict
    expect(conflictRun.conflicts).toBe(1);
    const bNotes = storeB.listNotes();
    const copyB = bNotes.find((x) => x.conflictOf === n.id)!;
    expect(copyB).toBeDefined();
    expect(copyB.content).toBe('B 的整段改写');
    expect(storeB.getNote(n.id)).toMatchObject({ content: 'A 的整段改写', serverRev: 5, dirty: false });
    void noticesB;

    // A 再同步：看到原卡片 rev4 与冲突副本
    await engineA.syncOnce();
    const copyA = storeA.listNotes().find((x) => x.conflictOf === n.id)!;
    expect(copyA).toBeDefined();
    expect(copyA.content).toBe('B 的整段改写');
    expect(copyA.dirty).toBe(false);
    expect(storeA.getNote(n.id)).toMatchObject({ content: 'A 的整段改写', serverRev: 5 });
    expect(storeA.listNotes().length).toBe(storeB.listNotes().length);
  });

  it('B 离线编辑时 A 删除并清理 → B 同步得到 gone，本地生成正常冲突副本；两端一致', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-mac-0001');
    const b = await login(h, 'dev-web-0002');
    const storeA = new InMemoryStore();
    const storeB = new InMemoryStore();
    let t = 1_766_100_000_000;
    const now = () => t;
    const engineA = new SyncEngine({ store: storeA, transport: transportFor(h, a.token), deviceId: a.deviceId, newId: () => uuidv7(), now });
    const engineB = new SyncEngine({ store: storeB, transport: transportFor(h, b.token), deviceId: b.deviceId, newId: () => uuidv7(), now });

    const n = engineA.createNote({ content: '将离开的卡片' });
    await engineA.syncOnce();
    await engineB.syncOnce();
    expect(storeB.getNote(n.id)?.serverRev).toBe(1);

    // A 删除（进回收站）并同步
    engineA.editNote(n.id, { deletedAt: now() });
    await engineA.syncOnce();
    await engineB.syncOnce();
    expect(storeB.getNote(n.id)?.deletedAt).not.toBeNull();

    // B 离线在回收站卡片上又改了一笔
    engineB.editNote(n.id, { content: 'B 离线时的新内容', deletedAt: null });

    // 31 天后：Cron 触发维护（这里手动调用同一入口），物理清理回收站（服务端与客户端时钟同时前进）
    const DAY = 24 * 60 * 60 * 1000;
    t += 31 * DAY;
    h.advance(31 * DAY);
    const maint = await h.request('/api/v1/maintenance/run', { method: 'POST', token: a.token });
    expect(maint.status).toBe(200);
    await engineA.syncOnce();
    // 服务端已物理清理；本地保留墓碑直到本机清理（不影响后续迟到写走 gone）
    expect(rawGet(h.db, 'SELECT id FROM notes WHERE id = ?', n.id)).toBeUndefined();

    // B 迟到写 → gone + 冲突副本
    const notices: SyncNotice[] = [];
    const engineB2 = new SyncEngine({
      store: storeB,
      transport: transportFor(h, b.token),
      deviceId: b.deviceId,
      newId: () => uuidv7(),
      now,
      onNotice: (x) => notices.push(x),
    });
    const s = await engineB2.syncOnce();
    expect(s.conflicts).toBe(1);
    expect(storeB.getNote(n.id)).toBeNull();
    const copy = storeB.listNotes().find((x) => x.conflictOf === n.id)!;
    expect(copy).toMatchObject({ content: 'B 离线时的新内容', deletedAt: null, dirty: false });
    expect(notices).toContainEqual({ type: 'gone', noteId: n.id, copyId: copy.id });

    // A 同步后也看到冲突副本
    await engineA.syncOnce();
    expect(storeA.getNote(copy.id)).toMatchObject({ content: 'B 离线时的新内容', deletedAt: null });
  });

  it('墓碑物理清理后新设备走快照重建（协议 v3）：不会复活旧卡片，快照游标等于当前最大 seq', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-mac-0001');
    const c = await login(h, 'dev-new-0003');
    const storeA = new InMemoryStore();
    let t = 1_766_100_000_000;
    const now = () => t;
    const engineA = new SyncEngine({ store: storeA, transport: transportFor(h, a.token), deviceId: a.deviceId, newId: () => uuidv7(), now });
    const n = engineA.createNote({ content: '会被清理的卡片' });
    await engineA.syncOnce();
    engineA.editNote(n.id, { deletedAt: now() });
    await engineA.syncOnce();
    const changesBefore = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM changes')?.n ?? 0;
    const DAY = 24 * 60 * 60 * 1000;
    t += 31 * DAY;
    h.advance(31 * DAY);
    const maint = await h.request('/api/v1/maintenance/run', { method: 'POST', token: a.token });
    expect(maint.status).toBe(200);
    expect(rawGet(h.db, 'SELECT id FROM notes WHERE id = ?', n.id)).toBeUndefined();
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM changes')?.n).toBe(changesBefore);

    const storeC = new InMemoryStore();
    const engineC = new SyncEngine({ store: storeC, transport: transportFor(h, c.token), deviceId: c.deviceId, newId: () => uuidv7(), now });
    await engineC.syncOnce();
    expect(storeC.listNotes()).toHaveLength(0);
    expect(storeC.getMeta().cursor).toBe(changesBefore);
  });

  it('附件：A 上传原图/缩略图并推卡片 → B 拉取后下载校验 SHA-256；无图卡片不受阻塞', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-mac-0001');
    const b = await login(h, 'dev-web-0002');
    const storeA = new InMemoryStore();
    const storeB = new InMemoryStore();
    // ADR-0037：不再前置跳过带附件卡片；服务端回 missing 后由钩子上传再重推
    const imgId = uuidv7();
    const pngSha = await sha256Hex(PNG_BYTES);
    let missingSeen: string[] = [];
    let ready = false;
    const engineA = new SyncEngine({
      store: storeA,
      transport: transportFor(h, a.token),
      deviceId: a.deviceId,
      newId: () => uuidv7(),
      onMissingAttachments: async (ids) => {
        missingSeen = ids;
        // 上传原图与缩略图（缩略图复用同一 PNG 字节，仅验证上传/下载链路）
        const upOrig = await h.request(`/api/v1/files/${imgId}?kind=orig`, {
          method: 'PUT',
          token: a.token,
          headers: { 'content-type': 'image/png', 'x-content-sha256': pngSha },
          body: PNG_BYTES,
        });
        const upThumb = await h.request(`/api/v1/files/${imgId}?kind=thumb`, {
          method: 'PUT',
          token: a.token,
          headers: { 'content-type': 'image/png', 'x-content-sha256': pngSha },
          body: PNG_BYTES,
        });
        ready = upOrig.status === 200 && upThumb.status === 200;
        return ready;
      },
    });
    const engineB = new SyncEngine({ store: storeB, transport: transportFor(h, b.token), deviceId: b.deviceId, newId: () => uuidv7() });
    const withImg = engineA.createNote({ content: '带图卡片', attachmentIds: [imgId] });
    const plain = engineA.createNote({ content: '纯文字卡片' });
    const first = await engineA.syncOnce();
    expect(missingSeen).toEqual([imgId]);
    expect(first).toMatchObject({ pushed: 2, needsRetry: false });
    expect(ready).toBe(true);
    expect(storeA.getNote(withImg.id)).toMatchObject({ serverRev: 1, dirty: false });
    expect(storeA.getNote(plain.id)?.dirty).toBe(false);
    await engineB.syncOnce();
    expect(storeB.getNote(withImg.id)).toMatchObject({ content: '带图卡片', attachmentIds: [imgId], serverRev: 1 });
    expect(storeB.getNote(plain.id)).toMatchObject({ content: '纯文字卡片' });
    const dl = await h.request(`/api/v1/files/${imgId}?kind=orig`, { token: b.token });
    expect(dl.status).toBe(200);
    expect(dl.headers.get('x-content-sha256')).toBe(pngSha);
    expect(new Uint8Array(await dl.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it('设置经 push/pull 在两端一致', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-mac-0001');
    const b = await login(h, 'dev-web-0002');
    const storeA = new InMemoryStore();
    const storeB = new InMemoryStore();
    const engineA = new SyncEngine({ store: storeA, transport: transportFor(h, a.token), deviceId: a.deviceId, newId: () => uuidv7() });
    const engineB = new SyncEngine({ store: storeB, transport: transportFor(h, b.token), deviceId: b.deviceId, newId: () => uuidv7() });
    engineA.setSetting({ theme: 'warm', dailyReviewCount: 5 });
    await engineA.syncOnce();
    await engineB.syncOnce();
    expect(storeB.getSetting()).toMatchObject({ value: { theme: 'warm', dailyReviewCount: 5 }, serverRev: 1, dirty: false });
    engineB.setSetting({ theme: 'warm', dailyReviewCount: 3 });
    await engineB.syncOnce();
    await engineA.syncOnce();
    expect(storeA.getSetting()).toMatchObject({ value: { theme: 'warm', dailyReviewCount: 3 }, serverRev: 2, dirty: false });
  });
});


const T0 = 1_766_100_000_000;

function localKb(over: Partial<LocalKb> = {}): LocalKb {
  return {
    id: uuidv7(), title: '读书笔记', description: '摘录', icon: null, sortOrder: 1024, pinned: false,
    createdAt: T0, updatedAt: T0, deletedAt: null, serverRev: 0, dirty: true, localEditSeq: 1, neverSynced: true,
    ...over,
  };
}

function localDoc(kbId: string, over: Partial<LocalDoc> = {}): LocalDoc {
  return {
    id: uuidv7(), kbId, parentId: null, title: '第一篇文档', content: '# 标题\n\n正文', icon: null,
    sortOrder: 1024, pinned: false, createdAt: T0, clientCreatedAt: T0, updatedAt: T0, deletedAt: null,
    conflictOf: null, attachmentIds: [], serverRev: 0, dirty: true, localEditSeq: 1, neverSynced: true,
    ...over,
  };
}

function docPayload(doc: LocalDoc): DocPutPayload {
  return {
    kbId: doc.kbId, parentId: doc.parentId, title: doc.title, content: doc.content, icon: doc.icon,
    sortOrder: doc.sortOrder, pinned: doc.pinned, createdAt: doc.clientCreatedAt, deletedAt: doc.deletedAt,
    conflictOf: doc.conflictOf, attachmentIds: [...doc.attachmentIds],
  };
}

function editLocalDoc(store: InMemoryStore, id: string, over: Partial<LocalDoc>): void {
  const cur = store.getDoc(id)!;
  store.putDoc({ ...cur, ...over, updatedAt: cur.updatedAt + 1, localEditSeq: cur.localEditSeq + 1, dirty: true });
}

function pendingDocDelete(store: InMemoryStore, id: string): void {
  const doc = store.getDoc(id)!;
  store.putDocPending({
    mutationId: uuidv7(), entityType: 'doc', entityId: id, baseRev: doc.serverRev, editSeq: doc.localEditSeq,
    kind: 'delete', payload: docPayload(doc), createdAt: Date.now(),
  });
  store.deleteDoc(id);
}

function pendingKbDelete(store: InMemoryStore, id: string): void {
  const kb = store.getKb(id)!;
  store.putDocPending({
    mutationId: uuidv7(), entityType: 'kb', entityId: id, baseRev: kb.serverRev, editSeq: kb.localEditSeq,
    kind: 'delete',
    payload: { title: kb.title, description: kb.description, icon: kb.icon, sortOrder: kb.sortOrder, pinned: kb.pinned, createdAt: kb.createdAt, deletedAt: kb.deletedAt },
    createdAt: Date.now(),
  });
  store.deleteKb(id);
}

describe('SyncEngine × Worker 文档域混跑（M66-02）', () => {
  it('旧客户端只拉卡片且游标越过文档变更；升级后补文档快照；新设备重建全部文档与卡片', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-mac-0001');
    const b = await login(h, 'dev-web-0002');
    const c = await login(h, 'dev-new-0003');
    const storeOld = new InMemoryStore();
    const oldEngine = new SyncEngine({ store: storeOld, transport: transportFor(h, a.token), deviceId: a.deviceId, newId: uuidv7 });
    const n = oldEngine.createNote({ content: '旧客户端的卡片' });
    await oldEngine.syncOnce();

    const storeB = new InMemoryStore();
    const engineB = new SyncEngine({ store: storeB, docsStore: storeB, transport: transportFor(h, b.token), deviceId: b.deviceId, newId: uuidv7 });
    const kb = localKb({ id: uuidv7() });
    const doc = localDoc(kb.id, { id: uuidv7() });
    storeB.putKb(kb);
    storeB.putDoc(doc);
    const sb = await engineB.syncOnce();
    expect(sb).toMatchObject({ pushed: 2, needsRetry: false });
    expect(storeB.getDoc(doc.id)).toMatchObject({ serverRev: 1, dirty: false });
    const maxSeq = rawGet<{ seq: number }>(h.db, 'SELECT COALESCE(MAX(seq), 0) AS seq FROM changes')!.seq;

    // 旧客户端再次同步：只拉卡片，但游标越过文档变更
    await oldEngine.syncOnce();
    expect(storeOld.getNote(n.id)?.content).toBe('旧客户端的卡片');
    expect(storeOld.getMeta().cursor).toBe(maxSeq);
    expect(storeOld.listKbs()).toHaveLength(0);
    expect(storeOld.listDocs()).toHaveLength(0);
    expect(storeOld.getLocalMeta('docs_snapshot_done')).toBeNull();

    // 升级：同本地库接入 docsStore，缺 docs_snapshot_done 时补一次文档快照，游标不倒退
    const upgraded = new SyncEngine({ store: storeOld, docsStore: storeOld, transport: transportFor(h, a.token), deviceId: a.deviceId, newId: uuidv7 });
    const su = await upgraded.syncOnce();
    expect(su).toMatchObject({ needsRetry: false });
    expect(storeOld.getKb(kb.id)).toMatchObject({ title: '读书笔记', serverRev: 1 });
    expect(storeOld.getDoc(doc.id)).toMatchObject({ content: '# 标题\n\n正文', serverRev: 1, dirty: false });
    expect(storeOld.getLocalMeta('docs_snapshot_done')).toBe('1');
    expect(storeOld.getMeta().cursor).toBe(maxSeq);

    // 新设备走快照重建：卡片 + 知识库 + 文档齐全
    const storeC = new InMemoryStore();
    const engineC = new SyncEngine({ store: storeC, docsStore: storeC, transport: transportFor(h, c.token), deviceId: c.deviceId, newId: uuidv7 });
    await engineC.syncOnce();
    expect(storeC.getNote(n.id)?.content).toBe('旧客户端的卡片');
    expect(storeC.getKb(kb.id)?.title).toBe('读书笔记');
    expect(storeC.getDoc(doc.id)).toMatchObject({ content: '# 标题\n\n正文', serverRev: 1, dirty: false });
    expect(storeC.getLocalMeta('docs_snapshot_done')).toBe('1');
    expect(storeC.getMeta().cursor).toBe(maxSeq);
  });

  it('文档冲突生成服务端冲突副本并两端收敛；doc.delete 广播移除其他设备 clean 文档但保留副本', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-mac-0001');
    const b = await login(h, 'dev-web-0002');
    const storeA = new InMemoryStore();
    const storeB = new InMemoryStore();
    const engineA = new SyncEngine({ store: storeA, docsStore: storeA, transport: transportFor(h, a.token), deviceId: a.deviceId, newId: uuidv7 });
    const noticesB: SyncNotice[] = [];
    const engineB = new SyncEngine({ store: storeB, docsStore: storeB, transport: transportFor(h, b.token), deviceId: b.deviceId, newId: uuidv7, onNotice: (x) => noticesB.push(x) });
    const kb = localKb({ id: uuidv7() });
    const doc = localDoc(kb.id, { id: uuidv7() });
    storeA.putKb(kb);
    storeA.putDoc(doc);
    await engineA.syncOnce();
    await engineB.syncOnce();
    expect(storeB.getDoc(doc.id)?.serverRev).toBe(1);

    editLocalDoc(storeA, doc.id, { content: 'A 的正文' });
    await engineA.syncOnce();
    editLocalDoc(storeB, doc.id, { content: 'B 的正文' });
    const conflict = await engineB.syncOnce();
    expect(conflict.conflicts).toBe(1);
    expect(storeB.getDoc(doc.id)).toMatchObject({ content: 'A 的正文', serverRev: 2, dirty: false });
    const copyB = storeB.listDocs().find((d) => d.conflictOf === doc.id)!;
    expect(copyB).toMatchObject({ content: 'B 的正文', dirty: false, serverRev: 1 });
    expect(noticesB).toContainEqual({ type: 'docConflict', docId: doc.id, copyId: copyB.id });
    await engineA.syncOnce();
    expect(storeA.getDoc(copyB.id)).toMatchObject({ content: 'B 的正文', conflictOf: doc.id, dirty: false });
    expect(storeA.listDocs().map((d) => d.id).sort()).toEqual(storeB.listDocs().map((d) => d.id).sort());

    // A 彻底删除原文文档 → B 广播删除 clean 原文档，副本保留
    pendingDocDelete(storeA, doc.id);
    const delA = await engineA.syncOnce();
    expect(delA).toMatchObject({ pushed: 1, remainingDirty: 0 });
    await engineB.syncOnce();
    expect(storeB.getDoc(doc.id)).toBeNull();
    expect(storeB.getDoc(copyB.id)).toMatchObject({ content: 'B 的正文' });
    await engineA.syncOnce();
    expect(storeA.getDoc(doc.id)).toBeNull();
    expect(storeA.getDoc(copyB.id)).toMatchObject({ content: 'B 的正文' });
  });

  it('A 彻底删库后 B 的离线 dirty 文档挂到「已恢复的文档」重推，两端收敛；软删墓碑经维护清理', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-mac-0001');
    const b = await login(h, 'dev-web-0002');
    const storeA = new InMemoryStore();
    const storeB = new InMemoryStore();
    const pngSha = await sha256Hex(PNG_BYTES);
    const engineA = new SyncEngine({ store: storeA, docsStore: storeA, transport: transportFor(h, a.token), deviceId: a.deviceId, newId: uuidv7 });
    const noticesB: SyncNotice[] = [];
    const engineB = new SyncEngine({
      store: storeB,
      docsStore: storeB,
      transport: transportFor(h, b.token),
      deviceId: b.deviceId,
      newId: uuidv7,
      onNotice: (x) => noticesB.push(x),
      onMissingAttachments: async (ids) => {
        let ok = true;
        for (const id of ids) {
          const res = await h.request(`/api/v1/files/${id}?kind=orig`, {
            method: 'PUT',
            token: b.token,
            headers: { 'content-type': 'image/png', 'x-content-sha256': pngSha },
            body: PNG_BYTES,
          });
          ok = ok && res.status === 200;
        }
        return ok;
      },
    });
    const kb = localKb({ id: uuidv7() });
    const doc = localDoc(kb.id, { id: uuidv7() });
    storeA.putKb(kb);
    storeA.putDoc(doc);
    await engineA.syncOnce();
    await engineB.syncOnce();
    expect(storeB.getDoc(doc.id)?.serverRev).toBe(1);

    // B 离线编辑并新增一张尚未上传的图片 → 推送先 missing，同时拉取 A 的删除广播
    const imgId = uuidv7();
    editLocalDoc(storeB, doc.id, { content: 'B 的离线草稿 ![图]', attachmentIds: [imgId] });
    pendingDocDelete(storeA, doc.id);
    await engineA.syncOnce();
    pendingKbDelete(storeA, kb.id);
    const delKb = await engineA.syncOnce();
    expect(delKb).toMatchObject({ pushed: 1, remainingDirty: 0 });

    const sb = await engineB.syncOnce();
    expect(sb).toMatchObject({ needsRetry: false, remainingDirty: 0 });
    expect(noticesB).toContainEqual(expect.objectContaining({ type: 'docsRecovered' }));
    const recoveredKb = storeB.listKbs().find((k) => k.title === '已恢复的文档')!;
    expect(recoveredKb).toBeDefined();
    expect(storeB.getDoc(doc.id)).toBeNull();
    const moved = storeB.listDocs().find((d) => d.kbId === recoveredKb.id)!;
    expect(moved.id).not.toBe(doc.id);
    expect(moved).toMatchObject({
      kbId: recoveredKb.id, content: 'B 的离线草稿 ![图]', attachmentIds: [imgId], serverRev: 1, dirty: false,
    });
    expect(storeB.getKb(kb.id)).toBeNull();

    // A 拉取恢复库与文档，两端一致
    await engineA.syncOnce();
    expect(storeA.getKb(recoveredKb.id)?.title).toBe('已恢复的文档');
    expect(storeA.getDoc(moved.id)).toMatchObject({ kbId: recoveredKb.id, content: 'B 的离线草稿 ![图]', attachmentIds: [imgId], serverRev: 1 });

    // 软删墓碑（doc.put deletedAt）在 30 天后由维护任务物理清理
    const tomb = localDoc(recoveredKb.id, { id: uuidv7(), title: '软删文档', deletedAt: T0 });
    storeA.putDoc(tomb);
    await engineA.syncOnce();
    expect(rawGet<{ id: string }>(h.db, 'SELECT id FROM docs WHERE id = ?', tomb.id)).toBeDefined();
    const DAY = 24 * 60 * 60 * 1000;
    h.advance(31 * DAY);
    const maint = await h.request('/api/v1/maintenance/run', { method: 'POST', token: a.token });
    expect(maint.status).toBe(200);
    expect(rawGet(h.db, 'SELECT id FROM docs WHERE id = ?', tomb.id)).toBeUndefined();
  });
});

// 保持 PushResult 类型引用，确保协议类型在各处一致
export type _Check = PushResult;
