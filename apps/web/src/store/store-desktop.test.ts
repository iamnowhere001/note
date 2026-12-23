import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_META, type LocalNote, type PendingMutation } from '@note/sync';
import { DesktopNoteStore } from './store-desktop.ts';
import type { SnapshotData, StoreOp } from './sqlite-protocol.ts';

interface ExecResponse {
  ok: boolean;
  storageFull: boolean;
  message: string;
  cleared: number | null;
}

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

function note(id: string, content = `内容 ${id}`): LocalNote {
  const t = 1_700_000_000_000;
  return {
    id,
    content,
    createdAt: t,
    clientCreatedAt: t,
    updatedAt: t,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    unlockAt: null,
    serverRev: 0,
    dirty: true,
    localEditSeq: 1,
    neverSynced: true,
  };
}

function pending(noteId: string): PendingMutation {
  return {
    mutationId: `m-${noteId}`,
    noteId,
    baseRev: 0,
    editSeq: 1,
    payload: { content: 'x', createdAt: 1, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] },
    createdAt: 1,
  };
}

function snapshot(notes: LocalNote[] = []): SnapshotData {
  const map: Record<string, LocalNote> = {};
  for (const n of notes) map[n.id] = n;
  return { notes: map, pending: {}, setting: null, meta: { ...DEFAULT_META } };
}

const ok = (cleared: number | null = null): ExecResponse => ({ ok: true, storageFull: false, message: '', cleared });
const fail = (storageFull: boolean): ExecResponse => ({ ok: false, storageFull, message: '本地写入失败', cleared: null });

function installTauri(invoke: Invoke): void {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { __TAURI_INTERNALS__: { invoke } },
  });
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
}

describe('桌面端本地库批量 IPC（性能）', () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'window');
  });

  it('同一事件循环内多次写入合并为一次 db_exec_batch 并保持操作顺序', async () => {
    const calls: Array<{ cmd: string; args?: Record<string, unknown> }> = [];
    const invoke = vi.fn(async (cmd: string, args?: Record<string, unknown>) => {
      calls.push({ cmd, args });
      const ops = (args?.ops ?? []) as StoreOp[];
      return ops.map(() => ok());
    });
    installTauri(invoke);
    const store = new DesktopNoteStore(snapshot([note('a')]), 'local');
    store.putNote(note('a'));
    store.putPending(pending('a'));
    store.putMeta({ ...DEFAULT_META, cursor: 3 });
    expect(invoke).not.toHaveBeenCalled();

    await flushMicrotasks();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.cmd).toBe('db_exec_batch');
    const ops = calls[0]?.args?.ops as StoreOp[];
    expect(ops.map((op) => op.type)).toEqual(['putNote', 'putPending', 'putMeta']);

    store.deleteNote('a');
    await flushMicrotasks();
    expect(calls).toHaveLength(2);
    const secondOps = (calls[1]?.args?.ops ?? []) as StoreOp[];
    expect(secondOps.map((op) => op.type)).toEqual(['deleteNote']);
  });

  it('处理中到达的新写入在上一批完成后继续发送，不阻塞也不丢失', async () => {
    let releaseFirst = () => {};
    const batches: string[][] = [];
    const invoke = vi.fn(async (_cmd: string, args?: Record<string, unknown>) => {
      const ops = (args?.ops ?? []) as StoreOp[];
      batches.push(ops.map((op) => op.type));
      if (batches.length === 1) {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }
      return ops.map(() => ok());
    });
    installTauri(invoke);
    const store = new DesktopNoteStore(snapshot(), 'local');
    store.putNote(note('a'));
    await flushMicrotasks();
    expect(batches).toEqual([['putNote']]);

    store.putNote(note('b'));
    store.putMeta({ ...DEFAULT_META });
    await flushMicrotasks();
    expect(batches).toHaveLength(1);
    releaseFirst();
    await flushMicrotasks();
    expect(batches).toEqual([['putNote'], ['putNote', 'putMeta']]);
  });

  it('批量结果中的配额不足通知订阅者，后续成功批次恢复；IPC 异常不抛出', async () => {
    let rejectNext = false;
    let batchCount = 0;
    const invoke = vi.fn(async (_cmd: string, args?: Record<string, unknown>) => {
      batchCount += 1;
      if (rejectNext) {
        rejectNext = false;
        throw new Error('IPC 不可用');
      }
      const ops = (args?.ops ?? []) as StoreOp[];
      return ops.map((_op, i) => (batchCount === 1 && i === 1 ? fail(true) : ok()));
    });
    installTauri(invoke);
    const store = new DesktopNoteStore(snapshot(), 'local');
    const seen: boolean[] = [];
    store.subscribeStorage((full) => seen.push(full));

    store.putNote(note('a'));
    store.putMeta({ ...DEFAULT_META });
    await flushMicrotasks();
    expect(seen).toEqual([true]);

    rejectNext = true;
    store.putNote(note('b'));
    await flushMicrotasks();
    expect(seen).toEqual([true]);

    store.putNote(note('c'));
    await flushMicrotasks();
    expect(seen).toEqual([true, false]);
  });

  it('搜索与历史查询仍走各自命令并返回结果', async () => {
    const hit = { note: note('a'), score: 2 };
    const invoke = vi.fn(async (cmd: string) => {
      if (cmd === 'db_search') return [hit];
      if (cmd === 'db_history') return [{ id: 1, content: '旧版本', savedAt: 10 }];
      return [];
    });
    installTauri(invoke);
    const store = new DesktopNoteStore(snapshot([note('a')]), 'local');
    await expect(store.searchNotes('睡眠')).resolves.toEqual([hit]);
    await expect(store.listHistory('a')).resolves.toEqual([{ id: 1, content: '旧版本', savedAt: 10 }]);
    expect(invoke).toHaveBeenCalledWith('db_search', { query: '睡眠' });
    expect(invoke).toHaveBeenCalledWith('db_history', { noteId: 'a' });
  });
});
