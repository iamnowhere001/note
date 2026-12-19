import { describe, expect, it } from 'vitest';
import type { PullChange, PullResponse } from '@note/core';
import { SyncEngine } from './engine.ts';
import { InMemoryStore } from './store.ts';
import { engineWith, fakeTransport, newId, snap } from './test-fixtures.ts';

describe('SyncEngine：pull 与设置同步', () => {
  it('pull：分页拉取、按 seq 应用、游标持久化；本地 dirty 卡片被跳过且 serverRev 不前移', async () => {
    const remoteNew = snap('remote-1', { content: '远端新卡片', rev: 1 });
    const localDirtyId = 'local-dirty';
    const remoteForDirty = snap(localDirtyId, { content: '别人的修改', rev: 5 });
    const pages: Record<number, PullResponse> = {
      0: { changes: [{ seq: 1, entityType: 'note', entityId: 'remote-1', op: 'upsert', rev: 1, note: remoteNew }], nextCursor: 1, hasMore: true, minCursor: 0, limits: { push: 3, pull: 50 } },
      1: { changes: [{ seq: 2, entityType: 'note', entityId: localDirtyId, op: 'upsert', rev: 5, note: remoteForDirty }], nextCursor: 2, hasMore: false, minCursor: 0, limits: { push: 3, pull: 50 } },
    };
    const { engine, store, calls } = engineWith({
      onPush() {
        // push 阶段全部返回 retry，避免干扰 pull 测试；但需要确保测试结束时 dirty 仍在
        return { status: 200, body: { results: [], cursor: 0, limits: { push: 3, pull: 50 } } };
      },
      onPull(after) {
        return { status: 200, body: pages[after] ?? { changes: [], nextCursor: after, hasMore: false, minCursor: 0, limits: { push: 3, pull: 50 } } };
      },
    });
    // 直接构造本地 dirty 卡片（模拟有未同步改动）
    store.putNote({
      id: localDirtyId,
      content: '我的本地修改',
      createdAt: 1,
      clientCreatedAt: 1,
      updatedAt: 1,
      pinned: false,
      deletedAt: null,
      conflictOf: null,
      attachmentIds: [],
      serverRev: 2,
      dirty: true,
      localEditSeq: 3,
      neverSynced: false,
    });
    // 放一个已应用的 pending 以免 push 阶段空转：先用空结果 → results 缺失不阻塞（push 循环最多 50 轮？）
    // 为避免 push 空转，直接使用 store 清空 dirty 的方式不可取；这里让 engine 只做 pull：临时把 dirty 置 false 后再恢复？改为直接调用 syncOnce 并限制 push 轮次成本可接受。
    const s = await engine.syncOnce();
    expect(store.getNote('remote-1')).toMatchObject({ content: '远端新卡片', serverRev: 1, dirty: false });
    expect(store.getNote(localDirtyId)).toMatchObject({ content: '我的本地修改', serverRev: 2, dirty: true, localEditSeq: 3 });
    expect(store.getMeta().cursor).toBe(2);
    expect(calls.pullArgs.map((a) => a.after)).toEqual([0, 1]);
    expect(s.pulled).toBe(1);
  });

  it('pull：旧 revision 不会回退已应用的新版本；本地新建未同步卡片不被远端同 ID 覆盖', async () => {
    const id = 'n-1';
    const { engine, store } = engineWith({
      onPush: () => ({ status: 200, body: { results: [], cursor: 0, limits: { push: 3, pull: 50 } } }),
      onPull() {
        return {
          status: 200,
          body: {
            changes: [{ seq: 1, entityType: 'note', entityId: id, op: 'upsert', rev: 2, note: snap(id, { content: '旧版本', rev: 2 }) }],
            nextCursor: 1,
            hasMore: false,
            minCursor: 0,
            limits: { push: 3, pull: 50 },
          },
        };
      },
    });
    store.putNote({
      id,
      content: '本地新版本',
      createdAt: 1,
      clientCreatedAt: 1,
      updatedAt: 1,
      pinned: false,
      deletedAt: null,
      conflictOf: null,
      attachmentIds: [],
      serverRev: 5,
      dirty: false,
      localEditSeq: 0,
      neverSynced: false,
    });
    await engine.syncOnce();
    expect(store.getNote(id)).toMatchObject({ content: '本地新版本', serverRev: 5 });
  });

  it('设置：push 成功 → serverRev 与 dirty 正确；远端设置变更通过 pull 落地；冲突时以服务端为准', async () => {
    let mode: 'ok' | 'conflict' = 'ok';
    const { engine, store } = engineWith({
      onPush(mutations) {
        const m = mutations[0]!;
        if (m.type !== 'setting.put') return { status: 200, body: { results: [], cursor: 0, limits: { push: 3, pull: 50 } } };
        if (mode === 'conflict') {
          return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'conflict', setting: { value: { theme: 'dark', reviewCount: 9 }, rev: 4 } }], cursor: 4, limits: { push: 3, pull: 50 } } };
        }
        return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'applied', setting: { value: m.payload.value, rev: 1 } }], cursor: 1, limits: { push: 3, pull: 50 } } };
      },
      onPull(after) {
        if (after !== 0) return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 0, limits: { push: 3, pull: 50 } } };
        return {
          status: 200,
          body: {
            changes: [{ seq: 1, entityType: 'setting', entityId: 'settings', op: 'upsert', rev: 1, setting: { value: { theme: 'light', reviewCount: 5 }, rev: 1 } }],
            nextCursor: 1,
            hasMore: false,
            minCursor: 0,
            limits: { push: 3, pull: 50 },
          },
        };
      },
    });
    expect(store.getSetting()).toBeNull();
    await engine.syncOnce();
    expect(store.getSetting()).toMatchObject({ value: { theme: 'light', reviewCount: 5 }, serverRev: 1, dirty: false });

    engine.setSetting({ theme: 'dark', reviewCount: 5 });
    const s = await engine.syncOnce();
    expect(s.pushed).toBe(1);
    expect(store.getSetting()).toMatchObject({ value: { theme: 'dark', reviewCount: 5 }, serverRev: 1, dirty: false, pending: null });

    // 冲突：设置无合并语义，以服务端当前值为准
    mode = 'conflict';
    engine.setSetting({ theme: 'dark', reviewCount: 7 });
    await engine.syncOnce();
    expect(store.getSetting()).toMatchObject({ value: { theme: 'dark', reviewCount: 9 }, serverRev: 4, dirty: false, pending: null });
  });

  it('设置冲突：push 等待响应期间本地又有新编辑 → 保留新值并继续 dirty，下轮以服务端 rev 重推', async () => {
    let engine!: SyncEngine;
    let pushCalls = 0;
    const h = engineWith({
      async onPush(mutations) {
        const m = mutations[0]!;
        if (m.type !== 'setting.put') return { status: 200, body: { results: [], cursor: 0, limits: { push: 3, pull: 50 } } };
        pushCalls += 1;
        if (pushCalls === 1) {
          // 响应返回前用户又改了一次设置
          engine.setSetting({ theme: 'light', reviewCount: 8 });
          return {
            status: 200,
            body: {
              results: [{ mutationId: m.mutationId, status: 'conflict', setting: { value: { theme: 'server' }, rev: 4 } }],
              cursor: 4,
              limits: { push: 3, pull: 50 },
            },
          };
        }
        return {
          status: 200,
          body: {
            results: [{ mutationId: m.mutationId, status: 'applied', setting: { value: m.payload.value, rev: m.baseRev + 1 } }],
            cursor: 5,
            limits: { push: 3, pull: 50 },
          },
        };
      },
    });
    engine = h.engine;
    engine.setSetting({ theme: 'light', reviewCount: 5 });
    await engine.syncOnce();
    const settingPuts = h.calls.pushBodies.map((b) => b[0]).filter((m) => m?.type === 'setting.put');
    expect(settingPuts.map((m) => (m?.type === 'setting.put' ? m.baseRev : -1))).toEqual([0, 4]);
    expect(h.store.getSetting()).toMatchObject({
      value: { theme: 'light', reviewCount: 8 },
      serverRev: 5,
      dirty: false,
      pending: null,
    });
  });

  it('设置冲突：服务端返回「无设置」→ 保留本地值并重新以 baseRev=0 推送，不能悄悄标记为已同步', async () => {
    let pushCalls = 0;
    const h = engineWith({
      onPush(mutations) {
        const m = mutations[0]!;
        if (m.type !== 'setting.put') return { status: 200, body: { results: [], cursor: 0, limits: { push: 3, pull: 50 } } };
        pushCalls += 1;
        if (pushCalls === 1) {
          return { status: 200, body: { results: [{ mutationId: m.mutationId, status: 'conflict', setting: null }], cursor: 0, limits: { push: 3, pull: 50 } } };
        }
        return {
          status: 200,
          body: {
            results: [{ mutationId: m.mutationId, status: 'applied', setting: { value: m.payload.value, rev: 1 } }],
            cursor: 1,
            limits: { push: 3, pull: 50 },
          },
        };
      },
    });
    h.store.putSetting({ value: { theme: 'dark' }, serverRev: 3, dirty: true, localEditSeq: 1, pending: null });
    await h.engine.syncOnce();
    const baseRevs = h.calls.pushBodies
      .map((b) => b[0])
      .filter((m) => m?.type === 'setting.put')
      .map((m) => (m?.type === 'setting.put' ? m.baseRev : -1));
    expect(baseRevs).toEqual([3, 0]);
    expect(h.store.getSetting()).toMatchObject({ value: { theme: 'dark' }, serverRev: 1, dirty: false, pending: null });
  });

  it('自适应限流：pull 失败后减半，成功后逐步恢复', async () => {
    let fail = true;
    const { engine, store } = engineWith({
      onPush: () => ({ status: 200, body: { results: [], cursor: 0, limits: { push: 3, pull: 50 } } }),
      onPull() {
        if (fail) return { status: 503, body: { error: 'unavailable', message: 'busy' } };
        return { status: 200, body: { changes: [], nextCursor: 0, hasMore: false, minCursor: 0, limits: { push: 3, pull: 50 } } };
      },
    });
    await engine.syncOnce();
    expect(store.getMeta().pullLimit).toBe(25);
    await engine.syncOnce();
    expect(store.getMeta().pullLimit).toBe(12);
    // 下限 10
    await engine.syncOnce();
    expect(store.getMeta().pullLimit).toBe(10);
    fail = false;
    for (let i = 0; i < 20; i += 1) await engine.syncOnce();
    expect(store.getMeta().pullLimit).toBe(35);
  });

  it('pull 分页中途失败：游标停在上次提交页，下一次从该游标续传无重复无丢失', async () => {
    let failOnce = true;
    const { engine, store, calls } = engineWith({
      onPush: () => ({ status: 200, body: { results: [], cursor: 0, limits: { push: 3, pull: 50 } } }),
      onPull(after) {
        if (after === 0) {
          return {
            status: 200,
            body: {
              changes: [{ seq: 1, entityType: 'note', entityId: 'p1', op: 'upsert', rev: 1, note: snap('p1', { content: '第一页', rev: 1 }) }],
              nextCursor: 1,
              hasMore: true,
              minCursor: 0,
              limits: { push: 3, pull: 50 },
            },
          };
        }
        if (failOnce) {
          failOnce = false;
          return { status: 503, body: { error: 'unavailable', message: 'busy' } };
        }
        return {
          status: 200,
          body: {
            changes: [{ seq: 2, entityType: 'note', entityId: 'p2', op: 'upsert', rev: 1, note: snap('p2', { content: '第二页', rev: 1 }) }],
            nextCursor: 2,
            hasMore: false,
            minCursor: 0,
            limits: { push: 3, pull: 50 },
          },
        };
      },
    });
    const s1 = await engine.syncOnce();
    expect(s1.needsRetry).toBe(true);
    expect(store.getMeta().cursor).toBe(1);
    expect(store.getNote('p1')).toMatchObject({ content: '第一页' });
    expect(store.getNote('p2')).toBeNull();
    const s2 = await engine.syncOnce();
    expect(s2.needsRetry).toBe(false);
    expect(store.getMeta().cursor).toBe(2);
    expect(store.getNote('p2')).toMatchObject({ content: '第二页' });
    expect(calls.pullArgs.map((a) => a.after)).toEqual([0, 1, 1]);
  });

  it('本地库被删/重建后从 after=0 全量拉回', async () => {
    const { engine, store } = engineWith({
      onPush: () => ({ status: 200, body: { results: [], cursor: 0, limits: { push: 3, pull: 50 } } }),
      onPull(after) {
        if (after > 0) return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 0, limits: { push: 3, pull: 50 } } };
        return {
          status: 200,
          body: {
            changes: [
              { seq: 1, entityType: 'note', entityId: 'a', op: 'upsert', rev: 1, note: snap('a', { content: 'A', rev: 1 }) },
              { seq: 2, entityType: 'note', entityId: 'b', op: 'upsert', rev: 1, note: snap('b', { content: 'B', rev: 1 }) },
            ],
            nextCursor: 2,
            hasMore: false,
            minCursor: 0,
            limits: { push: 3, pull: 50 },
          },
        };
      },
    });
    expect(store.listNotes()).toHaveLength(0);
    await engine.syncOnce();
    expect(store.listNotes().map((n) => n.content).sort()).toEqual(['A', 'B']);
    expect(store.getMeta().cursor).toBe(2);
  });

  it('pull 响应 minCursor 高于本地游标：清空本地并从 0 全量重拉', async () => {
    const { engine, store, calls } = engineWith({
      onPush: () => ({ status: 200, body: { results: [], cursor: 0, limits: { push: 3, pull: 50 } } }),
      onPull(after) {
        if (after === 5) {
          return { status: 200, body: { changes: [], nextCursor: 5, hasMore: false, minCursor: 10, limits: { push: 3, pull: 50 } } };
        }
        return {
          status: 200,
          body: {
            changes: [{ seq: 11, entityType: 'note', entityId: 'fresh', op: 'upsert', rev: 1, note: snap('fresh', { content: '重建后的卡片', rev: 1 }) }],
            nextCursor: 11,
            hasMore: false,
            minCursor: 10,
            limits: { push: 3, pull: 50 },
          },
        };
      },
    });
    store.putNote({
      id: 'old',
      content: '旧本地缓存',
      createdAt: 1,
      clientCreatedAt: 1,
      updatedAt: 1,
      pinned: false,
      deletedAt: null,
      conflictOf: null,
      attachmentIds: [],
      serverRev: 1,
      dirty: false,
      localEditSeq: 0,
      neverSynced: false,
    });
    store.putMeta({ ...store.getMeta(), cursor: 5 });
    await engine.syncOnce();
    expect(store.getNote('old')).toBeNull();
    expect(store.getNote('fresh')).toMatchObject({ content: '重建后的卡片', serverRev: 1, dirty: false });
    expect(store.getMeta().cursor).toBe(11);
    expect(calls.pullArgs.map((a) => a.after)).toEqual([5, 0]);
  });

  it('维护接口每天最多调用一次；失败不影响同步', async () => {
    let now = 1_766_100_000_000;
    let maintFail = false;
    const store = new InMemoryStore();
    const { transport, calls } = fakeTransport({
      onMaintenance() {
        return maintFail ? { status: 500, body: { error: 'internal_error', message: 'down' } } : { status: 200, body: { ok: true } };
      },
    });
    const engine = new SyncEngine({ store, transport, deviceId: 'dev-01', now: () => now, newId });
    await engine.syncOnce();
    expect(calls.maintenance).toBe(1);
    now += 60 * 60 * 1000;
    await engine.syncOnce();
    expect(calls.maintenance).toBe(1);
    now += 24 * 60 * 60 * 1000;
    maintFail = true;
    const s = await engine.syncOnce();
    expect(s.needsRetry).toBe(false); // 维护失败不算同步失败
    expect(calls.maintenance).toBe(2);
    // 失败不记录 lastMaintenanceAt，下次还会再试
    await engine.syncOnce();
    expect(calls.maintenance).toBe(3);
  });
});

describe('PullChange 类型占位', () => {
  it('PullChange 字段约定', () => {
    const c: PullChange = { seq: 1, entityType: 'note', entityId: 'a', op: 'upsert', rev: 1, note: snap('a') };
    expect(c.note?.rev).toBe(1);
  });
});

