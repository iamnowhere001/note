import { describe, expect, it } from 'vitest';
import type { PushResult } from '@note/core';
import { BACKLOG_BOOST_MIN, type SyncProgress } from './engine.ts';
import { engineWith, snap } from './test-fixtures.ts';

function applied(rev: number) {
  return (m: Parameters<NonNullable<Parameters<typeof engineWith>[0]['onPush']>>[0][number]): PushResult =>
    m.type === 'note.put'
      ? { mutationId: m.mutationId, status: 'applied', note: snap(m.noteId, { content: m.payload.content, rev }) }
      : { mutationId: m.mutationId, status: 'applied', note: null };
}

describe('SyncEngine：同步反馈（ADR-0047）', () => {
  it('服务端失败中断：needsRetry=true、interrupted=server，lastSyncAt 保持上一次成功时间；收敛后才更新', async () => {
    let mode: 'fail' | 'ok' = 'ok';
    let rev = 0;
    const { engine, store, setNow } = engineWith({
      onPush(mutations) {
        if (mode === 'fail') return { status: 503, body: { error: 'unavailable', message: 'D1 暂时不可用' } };
        rev += 1;
        return { status: 200, body: { results: mutations.map(applied(rev)), cursor: rev, limits: { push: 20, pull: 50 } } };
      },
    });
    store.putMeta({ ...store.getMeta(), lastSyncAt: 1000 });
    engine.createNote({ content: '第一版' });
    setNow(5000);

    mode = 'fail';
    const failed = await engine.syncOnce();
    expect(failed).toMatchObject({ needsRetry: true, interrupted: 'server' });
    expect(store.getMeta().lastSyncAt).toBe(1000);

    mode = 'ok';
    setNow(9000);
    const ok = await engine.syncOnce();
    expect(ok).toMatchObject({ needsRetry: false, interrupted: null });
    expect(store.getMeta().lastSyncAt).toBe(9000);
  });

  it('网络异常中断：interrupted=network，不把失败写成刚同步过', async () => {
    const { engine, store, setNow } = engineWith({
      onPush() {
        throw new Error('fetch failed');
      },
    });
    store.putMeta({ ...store.getMeta(), lastSyncAt: 2000 });
    engine.createNote({ content: '离线写的' });
    setNow(7000);
    const summary = await engine.syncOnce();
    expect(summary).toMatchObject({ needsRetry: true, interrupted: 'network' });
    expect(store.getMeta().lastSyncAt).toBe(2000);
  });

  it('请求超时中断：interrupted=timeout，与普通网络错误区分', async () => {
    const { engine, store } = engineWith({
      onPush() {
        const err = new Error('signal timed out');
        err.name = 'TimeoutError';
        throw err;
      },
    });
    engine.createNote({ content: '弱网下写的' });
    const summary = await engine.syncOnce();
    expect(summary).toMatchObject({ needsRetry: true, interrupted: 'timeout' });
    expect(store.getMeta().lastSyncAt).toBeNull();
  });

  it('onProgress 汇报已推与剩余，收敛后剩余归零', async () => {
    let rev = 0;
    const progress: SyncProgress[] = [];
    const { engine } = engineWith({
      onPush(mutations) {
        rev += 1;
        return { status: 200, body: { results: mutations.map(applied(rev)), cursor: rev, limits: { push: 20, pull: 50 } } };
      },
      onProgress: (p) => progress.push(p),
    });
    engine.createNote({ content: '一' });
    engine.createNote({ content: '二' });
    const summary = await engine.syncOnce();
    expect(summary).toMatchObject({ pushed: 2, remainingDirty: 0 });
    expect(progress.at(-1)).toEqual({ pushed: 2, remaining: 0 });
  });

  it('积压 ≥100 条时单批上限临时放大到 40（退避减半后按比例回落），不足阈值保持 20 条封顶', async () => {
    let rev = 0;
    const batches: number[] = [];
    const { engine } = engineWith({
      onPush(mutations) {
        batches.push(mutations.length);
        rev += 1;
        return { status: 200, body: { results: mutations.map(applied(rev)), cursor: rev, limits: { push: 20, pull: 50 } } };
      },
    });
    const total = BACKLOG_BOOST_MIN + 30;
    for (let i = 0; i < total; i += 1) engine.createNote({ content: `积压 ${i}` });
    const summary = await engine.syncOnce();
    expect(summary).toMatchObject({ pushed: total, remainingDirty: 0, needsRetry: false });
    expect(batches).toEqual([40, 40, 40, 10]);
  });

  it('退避把 pushLimit 减半后，积压放大批量按比例回落（10 → 20）；低于阈值时保持自适应批量', async () => {
    const batchSizes: number[] = [];
    let rev = 0;
    const { engine, store } = engineWith({
      onPush(mutations) {
        batchSizes.push(mutations.length);
        rev += 1;
        return { status: 200, body: { results: mutations.map(applied(rev)), cursor: rev, limits: { push: 20, pull: 50 } } };
      },
    });
    store.putMeta({ ...store.getMeta(), pushLimit: 10 });
    for (let i = 0; i < BACKLOG_BOOST_MIN; i += 1) engine.createNote({ content: `积压 ${i}` });
    await engine.syncOnce();
    expect(batchSizes.every((n) => n <= 20)).toBe(true);
    expect(batchSizes[0]).toBe(20);

    batchSizes.length = 0;
    const small = engineWith({
      onPush(mutations) {
        batchSizes.push(mutations.length);
        return { status: 200, body: { results: mutations.map(applied(1)), cursor: 1, limits: { push: 20, pull: 50 } } };
      },
    });
    for (let i = 0; i < 25; i += 1) small.engine.createNote({ content: `少量 ${i}` });
    await small.engine.syncOnce();
    expect(batchSizes[0]).toBe(20);
  });
});