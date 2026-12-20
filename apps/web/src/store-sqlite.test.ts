import { describe, expect, it, vi } from 'vitest';
import { SqliteNoteStore } from './store-sqlite.ts';
import type { SqliteWorkerClient } from './worker-client.ts';
import type { SnapshotData } from './sqlite-protocol.ts';

function emptySnapshot(): SnapshotData {
  return {
    notes: {},
    pending: {},
    setting: null,
    meta: {
      cursor: 0,
      pushLimit: 3,
      pullLimit: 50,
      pushStreak: 0,
      pullStreak: 0,
      lastSyncAt: null,
      lastMaintenanceAt: null,
      lastBackupAt: null,
    },
  };
}

function fakeClient() {
  const client = {
    onStorageEvent: null as null | ((full: boolean) => void),
    sendOp: vi.fn(),
    search: vi.fn(async () => []),
    addCapacity: vi.fn(async () => 8),
    close: vi.fn(),
  };
  return client;
}

describe('SQLite 本地库的配额不足状态（E6）', () => {
  it('Worker 上报 storageFull 时通知订阅者；后续写入成功时恢复为 false', () => {
    const client = fakeClient();
    const store = new SqliteNoteStore(client as unknown as SqliteWorkerClient, emptySnapshot());
    const seen: boolean[] = [];
    const unsubscribe = store.subscribeStorage((full) => seen.push(full));
    client.onStorageEvent?.(true);
    client.onStorageEvent?.(false);
    expect(seen).toEqual([true, false]);
    unsubscribe();
    client.onStorageEvent?.(true);
    expect(seen).toEqual([true, false]);
  });

  it('初始化快照为空时读写仍走内存镜像，不因等待 Worker 阻塞界面', () => {
    const client = fakeClient();
    const store = new SqliteNoteStore(client as unknown as SqliteWorkerClient, emptySnapshot());
    expect(store.listNotes()).toEqual([]);
  });
});
