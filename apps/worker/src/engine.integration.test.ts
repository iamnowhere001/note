/** 端到端：真实 Worker 应用 + 内存 D1/R2 + @note/sync 引擎（两台设备） */
import { describe, expect, it } from 'vitest';
import { SyncEngine, InMemoryStore, type SyncNotice, type SyncTransport } from '@note/sync';
import { uuidv7 } from '@note/core';
import { login, makeHarness, PNG_BYTES, setupOwner } from './test/harness.ts';
import { rawGet } from './test/node-d1.ts';
import { sha256Hex } from './util.ts';
import type { PushResult, SnapshotResponse, SyncResponse } from '@note/core';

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
    async sync(deviceId, mutations, after, limit) {
      return (await req('/api/v1/sync', {
        method: 'POST',
        body: JSON.stringify({ deviceId, after, limit, mutations }),
      })) as {
        status: number;
        body: SyncResponse | { error: string; message: string };
      };
    },
    async snapshot(after, limit) {
      const q = new URLSearchParams({ limit: String(limit) });
      if (after !== null) q.set('after', after);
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

// 保持 PushResult 类型引用，确保协议类型在各处一致
export type _Check = PushResult;
