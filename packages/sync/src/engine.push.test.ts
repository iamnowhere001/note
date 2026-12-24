import { describe, expect, it } from 'vitest';
import type { MutationInput, NoteSnapshot, PushResult } from '@note/core';
import { AuthError, ProtocolError, SyncEngine } from './engine.ts';
import { engineWith, snap } from './test-fixtures.ts';
import { InMemoryStore, type PendingMutation } from './store.ts';

describe('SyncEngine：本地编辑与 push 状态机', () => {
  it('新建卡片 → dirty=1；push applied 后 serverRev=1、dirty=false、待发队列清空', async () => {
    const server: NoteSnapshot[] = [];
    const { engine, store, calls } = engineWith({
      onPush(mutations) {
        const results: PushResult[] = mutations.map((m) => {
          if (m.type !== 'note.put') return { mutationId: m.mutationId, status: 'invalid' };
          const s = snap(m.noteId, { content: m.payload.content, createdAt: m.payload.createdAt, clientCreatedAt: m.payload.createdAt, rev: 1 });
          server.push(s);
          return { mutationId: m.mutationId, status: 'applied', note: s };
        });
        return { status: 200, body: { results, cursor: 1, limits: { push: 20, pull: 50 } } };
      },
    });

    const note = engine.createNote({ content: '第一张 #灵感' });
    expect(note).toMatchObject({ serverRev: 0, dirty: true, localEditSeq: 1, neverSynced: true });
    const pending = store.getPending(note.id);
    expect(pending).toBeNull(); // 尚未封包

    const summary = await engine.syncOnce();
    expect(summary).toMatchObject({ pushed: 1, pulled: 0, conflicts: 0, remainingDirty: 0, needsRetry: false });
    const after = store.getNote(note.id)!;
    expect(after).toMatchObject({ serverRev: 1, dirty: false, neverSynced: false, content: '第一张 #灵感' });
    expect(store.getPending(note.id)).toBeNull();
    expect(calls.pushBodies[0]![0]).toMatchObject({ type: 'note.put', baseRev: 0, editSeq: 1, noteId: note.id });

    // 没有 dirty 后再同步不发 push
    await engine.syncOnce();
    expect(calls.push).toBe(1);
  });

  it('无实际变化的编辑不递增 localEditSeq、不置 dirty', async () => {
    const { engine, store } = engineWith({});
    const note = engine.createNote({ content: '不变' });
    await engine.syncOnce();
    // 默认 fake 结果没有 note → 应视为 retry 而非 applied
    expect(store.getNote(note.id)!.dirty).toBe(true);
    const before = store.getNote(note.id)!;
    engine.editNote(note.id, { content: '不变' });
    expect(store.getNote(note.id)!.localEditSeq).toBe(before.localEditSeq);
  });

  it('retry/500：pushLimit 连续失败减半（20→10→5），保留同一 mutationId 重试，成功后逐步恢复', async () => {
    let fail = true;
    let serverRev = 0;
    const { engine, store, calls, notices } = engineWith({
      onPush(mutations) {
        if (fail) return { status: 503, body: { error: 'unavailable', message: 'D1 暂时不可用' } };
        const results = mutations.map((m) => {
          serverRev += 1;
          const note = m.type === 'note.put' ? snap(m.noteId, { rev: serverRev, content: m.payload.content }) : snap('x');
          return { mutationId: m.mutationId, status: 'applied' as const, note };
        });
        return { status: 200, body: { results, cursor: serverRev, limits: { push: 20, pull: 50 } } };
      },
    });
    const n = engine.createNote({ content: '会重试' });
    const s1 = await engine.syncOnce();
    expect(s1.needsRetry).toBe(true);
    expect(store.getMeta().pushLimit).toBe(10);
    expect(store.getNote(n.id)!.dirty).toBe(true);
    const firstPending = store.getPending(n.id)!;
    expect(notices.some((x) => x.type === 'retry')).toBe(true);

    // 再来一次：仍是失败，限流继续减半（10→5）；mutationId 不变
    await engine.syncOnce();
    expect(store.getMeta().pushLimit).toBe(5);
    expect(calls.pushBodies[1]![0]!.mutationId).toBe(firstPending.mutationId);

    fail = false;
    for (let i = 0; i < 20; i += 1) {
      engine.createNote({ content: `成功后第 ${i + 1} 张` });
      await engine.syncOnce();
    }
    expect(store.getNote(n.id)).toMatchObject({ dirty: false, serverRev: 1 });
    // 连续 20 次成功后恢复一档：5 → 6
    expect(store.getMeta().pushLimit).toBe(6);
  });

  it('push 期间并发本地编辑：不覆盖新编辑，serverRev 前进到结果 rev，并在下一轮用新 baseRev 推送', async () => {
    let engineRef: SyncEngine | null = null;
    let noteId = '';
    const received: MutationInput[][] = [];
    const { engine, store } = engineWith({
      onPush(mutations) {
        received.push(mutations);
        const m = mutations[0]!;
        if (m.type !== 'note.put') throw new Error('unexpected');
        if (received.length === 1) {
          // 第一次 push 在途时，用户又改了一版
          engineRef!.editNote(noteId, { content: '第二版（在途编辑）' });
          return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { content: '第一版', rev: 1 }) }], cursor: 1, limits: { push: 20, pull: 50 } } };
        }
        return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { content: m.payload.content, rev: 2 }) }], cursor: 2, limits: { push: 20, pull: 50 } } };
      },
    });
    engineRef = engine;
    const n = engine.createNote({ content: '第一版' });
    noteId = n.id;
    const summary = await engine.syncOnce();
    expect(summary.pushed).toBe(2);
    expect(summary.remainingDirty).toBe(0);
    const final = store.getNote(n.id)!;
    expect(final).toMatchObject({ content: '第二版（在途编辑）', serverRev: 2, dirty: false, localEditSeq: 0 });
    expect(received[1]![0]).toMatchObject({ baseRev: 1, editSeq: 2 });
    expect(received[1]![0]!.mutationId).not.toBe(received[0]![0]!.mutationId);
  });

  it('conflict 且等待响应期间本地又编辑：冲突副本保存已发出本地版本并干净落地，原卡片保留更新后的编辑、serverRev 推进并保持 dirty', async () => {
    let engineRef: SyncEngine | null = null;
    let noteId = '';
    let phase = 'init';
    let conflictCalls = 0;
    const { engine, store, notices, calls } = engineWith({
      onPush(mutations) {
        const m = mutations[0]!;
        if (m.type !== 'note.put') throw new Error('unexpected');
        if (phase === 'init') {
          return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { content: '原始', rev: 1 }) }], cursor: 1, limits: { push: 20, pull: 50 } } };
        }
        if (phase === 'conflict' && conflictCalls === 0) {
          conflictCalls += 1;
          engineRef!.editNote(noteId, { content: '本地第三版（在途）' });
          const copy = snap('copy-1', { content: '本地第二版', conflictOf: noteId, rev: 1, createdAt: 5, clientCreatedAt: 5 });
          return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'conflict', note: snap(noteId, { content: '远端版本', rev: 3 }), conflictCopy: copy }], cursor: 3, limits: { push: 20, pull: 50 } } };
        }
        // 原卡片保留在途编辑，用新的 baseRev 继续 push
        return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { content: m.payload.content, rev: 4 }) }], cursor: 4, limits: { push: 20, pull: 50 } } };
      },
    });
    engineRef = engine;
    const n = engine.createNote({ content: '原始' });
    noteId = n.id;
    await engine.syncOnce();

    phase = 'conflict';
    engine.editNote(n.id, { content: '本地第二版' });
    const s = await engine.syncOnce();
    expect(s.conflicts).toBe(1);
    // 冲突副本保存「已发出的本地第二版」，干净落地
    expect(store.getNote('copy-1')).toMatchObject({ conflictOf: n.id, content: '本地第二版', serverRev: 1, dirty: false });
    // 下一轮用新 baseRev 推送原卡片上更新的本地编辑，最终收敛
    expect(calls.pushBodies[2]![0]).toMatchObject({ noteId: n.id, baseRev: 3, editSeq: 2, payload: { content: '本地第三版（在途）' } });
    expect(store.getNote(n.id)).toMatchObject({ content: '本地第三版（在途）', serverRev: 4, dirty: false });
    expect(notices.some((x) => x.type === 'conflict' && x.copyId === 'copy-1')).toBe(true);
  });

  it('客户端新建卡片未来时间被夹紧到 now + 5 分钟，clientCreatedAt 保留原值', () => {
    const now = 1_766_100_000_000;
    const future = now + 10 * 60 * 60 * 1000;
    const { engine } = engineWith({ now: () => now });
    const n = engine.createNote({ content: '来自未来', createdAt: future });
    expect(n.createdAt).toBe(now + 5 * 60 * 1000);
    expect(n.clientCreatedAt).toBe(future);
  });

  it('附件缺失回执（missing）：保留同一 mutationId，补齐后下一轮重推成功且不屏蔽卡片', async () => {
    let uploaded = false;
    const missingCalls: string[][] = [];
    const { engine, store, calls, notices } = engineWith({
      onPush(mutations) {
        return {
          status: 200,
          body: {
            results: mutations.map((m) => {
              if (m.type === 'note.put' && m.payload.attachmentIds.length > 0 && !uploaded) {
                return { mutationId: m.mutationId, status: 'missing' as const, missing: [...m.payload.attachmentIds] };
              }
              return {
                mutationId: m.mutationId,
                status: 'applied' as const,
                note: snap(m.type === 'note.put' ? m.noteId : 'x', { rev: 1, content: m.type === 'note.put' ? m.payload.content : '' }),
              };
            }),
            cursor: 1,
            limits: { push: 20, pull: 50 },
          },
        };
      },
      onMissingAttachments(ids) {
        missingCalls.push(ids);
        uploaded = true;
        return true;
      },
    });
    const withImage = engine.createNote({ content: '带图卡片', attachmentIds: ['att-1'] });
    const summary = await engine.syncOnce();
    expect(summary).toMatchObject({ pushed: 1, needsRetry: false, remainingDirty: 0 });
    expect(missingCalls).toEqual([['att-1']]);
    // 同一 mutationId 重推，不是新的待发
    expect(calls.pushBodies).toHaveLength(2);
    expect(calls.pushBodies[0]![0]!.mutationId).toBe(calls.pushBodies[1]![0]!.mutationId);
    expect(store.getNote(withImage.id)).toMatchObject({ dirty: false, serverRev: 1 });
    expect(store.getPending(withImage.id)).toBeNull();
    expect(notices.some((n) => n.type === 'invalid')).toBe(false);
  });

  it('附件缺失且补齐失败：暂停本轮出站并标记 needsRetry，待发保留供下轮重试', async () => {
    let hookCalls = 0;
    const { engine, store, calls } = engineWith({
      onPush(mutations) {
        return {
          status: 200,
          body: {
            results: mutations.map((m) => ({
              mutationId: m.mutationId,
              status: 'missing' as const,
              missing: m.type === 'note.put' ? [...m.payload.attachmentIds] : [],
            })),
            cursor: 1,
            limits: { push: 20, pull: 50 },
          },
        };
      },
      onMissingAttachments() {
        hookCalls += 1;
        return false;
      },
    });
    const withImage = engine.createNote({ content: '带图卡片', attachmentIds: ['att-2'] });
    const summary = await engine.syncOnce();
    expect(summary).toMatchObject({ pushed: 0, needsRetry: true });
    expect(hookCalls).toBe(1);
    expect(calls.pushBodies).toHaveLength(1);
    expect(store.getNote(withImage.id)).toMatchObject({ dirty: true, serverRev: 0 });
    expect(store.getPending(withImage.id)).not.toBeNull();
  });

  it('附件缺失钩子反复返回 true 但服务端持续 missing：同次同步最多补传重推 2 次即停下', async () => {
    let hookCalls = 0;
    const { engine } = engineWith({
      onPush(mutations) {
        return {
          status: 200,
          body: {
            results: mutations.map((m) => ({
              mutationId: m.mutationId,
              status: 'missing' as const,
              missing: m.type === 'note.put' ? [...m.payload.attachmentIds] : [],
            })),
            cursor: 1,
            limits: { push: 20, pull: 50 },
          },
        };
      },
      onMissingAttachments() {
        hookCalls += 1;
        return true;
      },
    });
    engine.createNote({ content: '带图卡片', attachmentIds: ['att-3'] });
    const summary = await engine.syncOnce();
    expect(hookCalls).toBe(2);
    expect(summary).toMatchObject({ pushed: 0, needsRetry: true });
  });

  it('gone：物理清理后的迟到写 → 删除本地原卡片，冲突副本正常落地并通知 gone', async () => {
    let phase = 'init';
    const { engine, store, notices } = engineWith({
      onPush(mutations) {
        const m = mutations[0]!;
        if (m.type !== 'note.put') throw new Error('unexpected');
        if (phase === 'init') {
          return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { content: '原始', rev: 1 }) }], cursor: 1, limits: { push: 20, pull: 50 } } };
        }
        return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'gone', note: null, conflictCopy: snap('copy-gone', { content: '迟到修改', conflictOf: m.noteId, rev: 1 }) }], cursor: 2, limits: { push: 20, pull: 50 } } };
      },
    });
    const n = engine.createNote({ content: '原始' });
    await engine.syncOnce();
    phase = 'gone';
    engine.editNote(n.id, { content: '迟到修改' });
    const s = await engine.syncOnce();
    expect(s.conflicts).toBe(1);
    expect(store.getNote(n.id)).toBeNull();
    expect(store.getNote('copy-gone')).toMatchObject({ content: '迟到修改', conflictOf: n.id, dirty: false, serverRev: 1, neverSynced: false });
    expect(notices).toContainEqual({ type: 'gone', noteId: n.id, copyId: 'copy-gone' });
  });

  it('invalid：不无限重试，通知 invalid；再次编辑后解除屏蔽可重新推送', async () => {
    let invalid = true;
    const { engine, store, calls, notices } = engineWith({
      onPush(mutations) {
        const m = mutations[0]!;
        if (invalid) return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'invalid', reason: 'payload.content: 正文最多 10000 字' }], cursor: 0, limits: { push: 20, pull: 50 } } };
        if (m.type !== 'note.put' && m.type !== 'note.delete') throw new Error('unexpected mutation');
        return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { rev: 1, content: 'ok' }) }], cursor: 1, limits: { push: 20, pull: 50 } } };
      },
    });
    const n = engine.createNote({ content: 'x'.repeat(10) });
    const s = await engine.syncOnce();
    expect(s.needsRetry).toBe(false);
    expect(calls.push).toBe(1);
    expect(store.getNote(n.id)!.dirty).toBe(true); // 本地内容不丢
    expect(notices).toContainEqual({ type: 'invalid', noteId: n.id, reason: 'payload.content: 正文最多 10000 字' });
    await engine.syncOnce();
    expect(calls.push).toBe(1); // 已屏蔽，不再重复发送
    invalid = false;
    engine.editNote(n.id, { content: 'ok' });
    const s2 = await engine.syncOnce();
    expect(s2.remainingDirty).toBe(0);
    expect(store.getNote(n.id)).toMatchObject({ dirty: false, serverRev: 1 });
  });

  it('401 → AuthError；426 → ProtocolError', async () => {
    const a = engineWith({ onPush: () => ({ status: 401, body: { error: 'unauthorized', message: 'x' } }) });
    a.engine.createNote({ content: 'x' });
    await expect(a.engine.syncOnce()).rejects.toBeInstanceOf(AuthError);
    const b = engineWith({ onPush: () => ({ status: 426, body: { error: 'protocol_unsupported', message: 'x' } }) });
    b.engine.createNote({ content: 'x' });
    await expect(b.engine.syncOnce()).rejects.toBeInstanceOf(ProtocolError);
  });

  it('批量 push：limit=3 时 5 张 dirty 分 2 批（3+2）发送', async () => {
    const { engine, store, calls } = engineWith({
      onPush(mutations) {
        return {
          status: 200,
          body: {
            results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'applied' as const, note: snap(m.type === 'note.put' ? m.noteId : 'x', { rev: 1 }) })),
            cursor: 1,
            limits: { push: 20, pull: 50 },
          },
        };
      },
    });
    store.putMeta({ ...store.getMeta(), pushLimit: 3 });
    for (let i = 0; i < 5; i += 1) engine.createNote({ content: `n${i}` });
    const s = await engine.syncOnce();
    expect(s.pushed).toBe(5);
    expect(calls.pushBodies.map((b) => b.length)).toEqual([3, 2]);
  });

  it('单往返：同一轮请求里推送本地 dirty 并应用远端变更（1 次 sync = 1 次 push + 1 次 pull）', async () => {
    const remote = snap('remote-9', { content: '远端新增', rev: 2 });
    const { engine, store, calls } = engineWith({
      onPush(mutations) {
        return {
          status: 200,
          body: {
            results: mutations.map((m) => ({
              mutationId: m.mutationId,
              status: 'applied' as const,
              note: snap(m.type === 'note.put' ? m.noteId : 'x', { rev: 1, content: m.type === 'note.put' ? m.payload.content : '' }),
            })),
            cursor: 1,
            limits: { push: 20, pull: 50 },
          },
        };
      },
      onPull(after) {
        if (after > 0) {
          return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 0, limits: { push: 20, pull: 50 } } };
        }
        return {
          status: 200,
          body: {
            changes: [{ seq: 1, entityType: 'note', entityId: remote.id, op: 'upsert', rev: remote.rev, note: remote }],
            nextCursor: 1,
            hasMore: false,
            minCursor: 0,
            limits: { push: 20, pull: 50 },
          },
        };
      },
    });
    const n = engine.createNote({ content: '本地新增' });
    const s = await engine.syncOnce();
    expect(s).toMatchObject({ pushed: 1, pulled: 1, conflicts: 0, remainingDirty: 0, needsRetry: false });
    expect(calls.sync).toBe(1);
    expect(calls.push).toBe(1);
    expect(calls.pull).toBe(1);
    expect(store.getNote(n.id)).toMatchObject({ content: '本地新增', serverRev: 1, dirty: false });
    expect(store.getNote(remote.id)).toMatchObject({ content: '远端新增', serverRev: 2, dirty: false });
    expect(store.getMeta().cursor).toBe(1);
  });

  it('统一出站批次：delete 待发 + dirty 卡片 + setting 同批一次送达（顺序 delete → note → setting）', async () => {
    const store = new InMemoryStore();
    store.putMeta({ ...store.getMeta(), cursor: 5, pushLimit: 10 });
    store.putNote({
      id: 'del-1',
      content: '已同步后彻底删除',
      createdAt: 1,
      clientCreatedAt: 1,
      updatedAt: 1,
      pinned: false,
      deletedAt: 2,
      conflictOf: null,
      attachmentIds: [],
      serverRev: 1,
      dirty: false,
      localEditSeq: 1,
      neverSynced: false,
    });
    const deletePending: PendingMutation = {
      mutationId: 'mut-del-1',
      noteId: 'del-1',
      baseRev: 1,
      editSeq: 1,
      kind: 'delete',
      payload: { content: '已同步后彻底删除', createdAt: 1, pinned: false, deletedAt: 2, conflictOf: null, attachmentIds: [] },
      createdAt: 3,
    };
    store.putPending(deletePending);
    store.deleteNote('del-1');
    store.putSetting({ value: { theme: 'dark' }, serverRev: 0, dirty: true, localEditSeq: 1, pending: null });

    const { engine, calls } = engineWith(
      {
        onPush(mutations) {
          const results: PushResult[] = mutations.map((m) => {
            if (m.type === 'note.delete') return { mutationId: m.mutationId, status: 'applied', note: null };
            if (m.type === 'setting.put') {
              return { mutationId: m.mutationId, status: 'applied', setting: { value: m.payload.value, rev: m.baseRev + 1 } };
            }
            if (m.type !== 'note.put') throw new Error('unexpected mutation');
            return { mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { rev: 1, content: m.payload.content }) };
          });
          return { status: 200, body: { results, cursor: 6, limits: { push: 20, pull: 50 } } };
        },
        onPull: (after) => ({
          status: 200,
          body: { changes: [], nextCursor: after, hasMore: false, minCursor: 0, limits: { push: 20, pull: 50 } },
        }),
      },
      store,
    );
    const fresh = engine.createNote({ content: '本地新建' });
    const summary = await engine.syncOnce();
    expect(summary).toMatchObject({ pushed: 3, conflicts: 0, needsRetry: false, remainingDirty: 0 });
    expect(calls.sync).toBe(1);
    expect(calls.pushBodies).toHaveLength(1);
    expect(calls.pushBodies[0]!.map((m) => m.type)).toEqual(['note.delete', 'note.put', 'setting.put']);
    expect(calls.pushBodies[0]![0]).toMatchObject({ mutationId: 'mut-del-1', noteId: 'del-1', baseRev: 1 });
    expect(store.getPending('del-1')).toBeNull();
    expect(store.getNote(fresh.id)).toMatchObject({ serverRev: 1, dirty: false });
    expect(store.getSetting()).toMatchObject({ value: { theme: 'dark' }, serverRev: 1, dirty: false, pending: null });
  });
});
