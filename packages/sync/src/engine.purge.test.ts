import { describe, expect, it } from 'vitest';
import type { MutationInput, PushResult } from '@note/core';
import { engineWith, snap } from './test-fixtures.ts';

describe('SyncEngine：回收站彻底删除（ADR-0029）', () => {
  it('从未上传过的卡片：只删本地，不产生待发也不发 push', async () => {
    const { engine, store, calls } = engineWith({});
    const note = engine.createNote({ content: '本机新建' });
    engine.purgeNote(note.id);
    expect(store.getNote(note.id)).toBeNull();
    expect(store.listPending()).toHaveLength(0);
    await engine.syncOnce();
    expect(calls.push).toBe(0);
  });

  it('已同步卡片：本地立刻消失，push note.delete（携带 baseRev）；applied 后清空待发与剩余计数', async () => {
    const { engine, store, calls } = engineWith({
      onPush(mutations) {
        const m = mutations[0]!;
        if (m.type === 'note.put') {
          return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { content: m.payload.content, rev: 1 }) }], cursor: 1, limits: { push: 20, pull: 50 } } };
        }
        return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', note: null }], cursor: 2, limits: { push: 20, pull: 50 } } };
      },
    });
    const note = engine.createNote({ content: '会同步' });
    await engine.syncOnce();
    expect(store.getNote(note.id)).toMatchObject({ serverRev: 1, dirty: false });

    engine.purgeNote(note.id);
    expect(store.getNote(note.id)).toBeNull();
    const pending = store.getPending(note.id)!;
    expect(pending).toMatchObject({ kind: 'delete', baseRev: 1 });

    const summary = await engine.syncOnce();
    expect(summary.pushed).toBe(1);
    expect(summary.remainingDirty).toBe(0);
    expect(calls.pushBodies[1]![0]).toMatchObject({ type: 'note.delete', noteId: note.id, baseRev: 1, mutationId: pending.mutationId });
    expect(store.getPending(note.id)).toBeNull();
  });

  it('网络失败：保留同一条 delete 待发（mutationId 不变）下轮重试；duplicate 视为成功', async () => {
    let fail = false;
    let status: PushResult['status'] = 'applied';
    const { engine, store, calls } = engineWith({
      onPush(mutations) {
        if (fail) return { status: 503, body: { error: 'unavailable', message: '服务端暂时不可用' } };
        return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status, note: m.type === 'note.put' ? snap(m.noteId, { content: m.payload.content, rev: 1 }) : null })), cursor: 2, limits: { push: 20, pull: 50 } } };
      },
    });
    const note = engine.createNote({ content: '离线删除' });
    await engine.syncOnce();
    fail = true;
    engine.purgeNote(note.id);
    const before = store.getPending(note.id)!;
    const s1 = await engine.syncOnce();
    expect(s1.needsRetry).toBe(true);
    expect(s1.remainingDirty).toBe(1);
    expect(store.getPending(note.id)?.mutationId).toBe(before.mutationId);

    fail = false;
    status = 'duplicate';
    const s2 = await engine.syncOnce();
    expect(s2.needsRetry).toBe(false);
    expect(s2.remainingDirty).toBe(0);
    expect(store.getPending(note.id)).toBeNull();
    const deleteBody = calls.pushBodies.flat().find((m) => m.type === 'note.delete');
    expect(deleteBody?.mutationId).toBe(before.mutationId);
  });

  it('远端已被其他设备恢复并更新：以远端快照为准放回本地并提示 restored', async () => {
    const { engine, store, notices } = engineWith({
      onPush(mutations) {
        const m = mutations[0]!;
        if (m.type === 'note.put') {
          return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { content: '原始', rev: 1 }) }], cursor: 1, limits: { push: 20, pull: 50 } } };
        }
        if (m.type !== 'note.delete') throw new Error('unexpected mutation');
        return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'conflict', note: snap(m.noteId, { content: '另一台设备恢复了', rev: 2 }) }], cursor: 2, limits: { push: 20, pull: 50 } } };
      },
    });
    const note = engine.createNote({ content: '原始' });
    await engine.syncOnce();
    engine.purgeNote(note.id);
    await engine.syncOnce();
    expect(store.getNote(note.id)).toMatchObject({ content: '另一台设备恢复了', deletedAt: null, serverRev: 2, dirty: false });
    expect(store.getPending(note.id)).toBeNull();
    expect(notices.some((n) => n.type === 'restored')).toBe(true);
  });

  it('旧版服务器返回 invalid：卡片放回回收站并提示 purgeUnsupported，不静默丢失内容', async () => {
    const { engine, store, notices } = engineWith({
      onPush(mutations) {
        const m = mutations[0]!;
        if (m.type === 'note.put') {
          return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { content: '旧服务器', rev: 1 }) }], cursor: 1, limits: { push: 20, pull: 50 } } };
        }
        return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'invalid', reason: 'type: Invalid literal value' }], cursor: 1, limits: { push: 20, pull: 50 } } };
      },
    });
    const note = engine.createNote({ content: '旧服务器' });
    await engine.syncOnce();
    engine.editNote(note.id, { deletedAt: 1_766_100_500_000 });
    engine.purgeNote(note.id);
    expect(store.getNote(note.id)).toBeNull();
    const summary = await engine.syncOnce();
    expect(summary.needsRetry).toBe(false);
    expect(store.getPending(note.id)).toBeNull();
    expect(store.getNote(note.id)).toMatchObject({
      content: '旧服务器',
      deletedAt: 1_766_100_500_000,
      serverRev: 1,
      dirty: false,
      neverSynced: false,
    });
    expect(notices.some((n) => n.type === 'purgeUnsupported')).toBe(true);
  });

  it('pull 收到 op=delete：删掉本地干净副本；本地有未同步改动则保留', async () => {
    const remote = snap('n-1', { content: '被其他设备彻底删除', rev: 2, deletedAt: 100 });
    const { engine, store } = engineWith({
      onPull(_after, _limit, call) {
        if (call === 1) return { status: 200, body: { changes: [], nextCursor: 1, hasMore: false, minCursor: 0, limits: { push: 20, pull: 50 } } };
        return {
          status: 200,
          body: { changes: [{ seq: 2, entityType: 'note', entityId: 'n-1', op: 'delete', rev: 3 }], nextCursor: 2, hasMore: false, minCursor: 0, limits: { push: 20, pull: 50 } },
        };
      },
      onSnapshot() {
        return { status: 200, body: { notes: [remote], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 1, limits: { push: 20, pull: 50 } } };
      },
    });
    // 先通过快照拿到一张干净卡片
    await engine.syncOnce();
    expect(store.getNote('n-1')).not.toBeNull();
    const summary = await engine.syncOnce();
    expect(summary.pulled).toBe(1);
    expect(store.getNote('n-1')).toBeNull();
  });

  it('待发的彻底删除不会被旧快照复活', async () => {
    let serverId = '';
    const { engine, store } = engineWith({
      onPush(mutations) {
        const m = mutations[0]!;
        if (m.type === 'note.put') {
          serverId = m.noteId;
          return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { content: '旧快照', rev: 1, deletedAt: 100 }) }], cursor: 1, limits: { push: 20, pull: 50 } } };
        }
        return { status: 503, body: { error: 'unavailable', message: '稍后重试' } };
      },
      onSnapshot() {
        return { status: 200, body: { notes: [snap(serverId, { content: '旧快照', rev: 1, deletedAt: 100 })], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 1, limits: { push: 20, pull: 50 } } };
      },
    });
    const n = engine.createNote({ content: '旧快照' });
    await engine.syncOnce();
    engine.editNote(n.id, { deletedAt: 100 });
    engine.purgeNote(n.id);
    // 重置游标走快照，模拟另一台设备/重建
    store.putMeta({ ...store.getMeta(), cursor: 0 });
    await engine.syncOnce();
    expect(store.getNote(n.id)).toBeNull();
    expect(store.getPending(n.id)?.kind).toBe('delete');
  });

  it('批量：delete 待发与普通写入共用一批，不超过 pushLimit', async () => {
    const { engine, store, calls } = engineWith({
      onPush(mutations) {
        const results: PushResult[] = mutations.map((m: MutationInput) => ({ mutationId: m.mutationId, status: 'applied', note: m.type === 'note.put' ? snap(m.noteId, { rev: 1 }) : null }));
        return { status: 200, body: { results, cursor: 1, limits: { push: 20, pull: 50 } } };
      },
    });
    const trashed = engine.createNote({ content: '先删' });
    await engine.syncOnce();
    engine.purgeNote(trashed.id);
    engine.createNote({ content: '新写的' });
    await engine.syncOnce();
    const types = calls.pushBodies[calls.pushBodies.length - 1]!.map((m) => m.type);
    expect(types).toContain('note.delete');
    expect(types).toContain('note.put');
    expect(store.listPending()).toHaveLength(0);
  });
});