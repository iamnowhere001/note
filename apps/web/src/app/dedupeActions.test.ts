import { SyncEngine, type SyncTransport } from '@note/sync';
import { describe, expect, it } from 'vitest';
import { cleanupDuplicateNotes, scanDuplicateNotes, undoDuplicateNotes } from './dedupeActions.ts';
import { buildSettingsCallbacks } from './settingsActions.ts';
import { LocalStorageNoteStore } from '../store/store.ts';

const BASE = new Date(2024, 5, 24, 21, 11, 0).getTime();
const NOW = BASE + 86_400_000;

function makeTransport(): SyncTransport {
  return {
    sync: async (_deviceId, mutations, after) => ({
      status: 200,
      body: {
        results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'applied' as const })),
        changes: [],
        nextCursor: after,
        hasMore: false,
        minCursor: 0,
        limits: { push: 3, pull: 50 },
      },
    }),
    snapshot: async () => ({
      status: 200,
      body: { notes: [], setting: null, nextAfter: null, snapshotCursor: 0, hasMore: false, limits: { push: 3, pull: 50 } },
    }),
  };
}

function setup() {
  const store = new LocalStorageNoteStore(`test.dedupe.${Math.random()}`);
  let seq = 0;
  const engine = new SyncEngine({
    store,
    transport: makeTransport(),
    deviceId: 'device-1',
    now: () => NOW,
    newId: () => `id-${++seq}`,
  });
  return { store, engine };
}

function callbacks(store: LocalStorageNoteStore, engine: SyncEngine) {
  let refreshed = 0;
  let scheduled = 0;
  const cb = buildSettingsCallbacks({
    store,
    engine,
    baseUrlRef: { current: '' },
    setBaseUrl: () => {},
    setSyncEnabled: () => {},
    refreshSession: async () => null,
    setEmail: () => {},
    setDevices: () => {},
    setProtocolTooOld: () => {},
    setSyncError: () => {},
    setLastSyncAt: () => {},
    setTheme: () => {},
    runSync: async () => {},
    refresh: () => {
      refreshed += 1;
    },
    scheduleSync: () => {
      scheduled += 1;
    },
    showToast: () => {},
    backupNow: () => {},
    refreshBackups: () => {},
    clearImageCache: async () => 0,
    onStoreSwitch: () => {},
  });
  return { cb, counts: () => ({ refreshed, scheduled }) };
}

describe('设置页笔记去重操作', () => {
  it('扫描只读不写库；清理时每组保留一张、合并置顶与附件，其余移入回收站，撤销完整还原', () => {
    const { store, engine } = setup();
    const duplicate = engine.createNote({ content: '同一段正文', createdAt: BASE, attachmentIds: ['img-old'] });
    const keeper = engine.createNote({ content: '同一段正文', createdAt: BASE, pinned: true, attachmentIds: ['img-keep'] });
    const unrelated = engine.createNote({ content: '同一段正文', createdAt: BASE + 1000 });
    const { cb, counts } = callbacks(store, engine);

    const scan = cb.scanDuplicates();
    expect(scan.groupCount).toBe(1);
    expect(scan.duplicateCount).toBe(1);
    expect(scan.scannedCount).toBe(3);
    expect(scan.groups[0]).toMatchObject({ keeperId: keeper.id, count: 2, pinned: true, attachmentCount: 2 });
    expect(store.getNote(duplicate.id)?.deletedAt).toBeNull();
    expect(counts()).toEqual({ refreshed: 0, scheduled: 0 });

    const result = cb.dedupeNotes();
    expect(result.ok).toBe(true);
    expect(result).toMatchObject({ groups: 1, removed: 1 });
    expect(result.undo).not.toBeNull();
    const duplicateAfter = store.getNote(duplicate.id);
    expect(duplicateAfter?.deletedAt).not.toBeNull();
    expect(result.undo?.deletedAt).toBe(duplicateAfter?.deletedAt);
    expect(store.getNote(unrelated.id)?.deletedAt).toBeNull();
    const merged = store.getNote(keeper.id)!;
    expect(merged.pinned).toBe(true);
    expect(merged.attachmentIds).toEqual(['img-keep', 'img-old']);
    expect(result.undo?.duplicateIds).toEqual([duplicate.id]);
    expect(counts()).toEqual({ refreshed: 1, scheduled: 1 });
    expect(cb.scanDuplicates().duplicateCount).toBe(0);

    const undo = cb.undoDedupe(result.undo!);
    expect(undo).toEqual({ ok: true, restored: 1 });
    expect(store.getNote(duplicate.id)?.deletedAt).toBeNull();
    const reverted = store.getNote(keeper.id)!;
    expect(reverted.pinned).toBe(true);
    expect(reverted.attachmentIds).toEqual(['img-keep']);
    expect(counts()).toEqual({ refreshed: 2, scheduled: 2 });
    expect(cb.scanDuplicates().duplicateCount).toBe(1);
  });

  it('没有重复时不刷新、不触发同步，清空结果不进入同步队列', () => {
    const { store, engine } = setup();
    engine.createNote({ content: '唯一一张', createdAt: BASE });
    const { cb, counts } = callbacks(store, engine);
    expect(cb.scanDuplicates()).toMatchObject({ groupCount: 0, duplicateCount: 0 });
    expect(cb.dedupeNotes()).toEqual({ ok: true, groups: 0, removed: 0, undo: null });
    expect(counts()).toEqual({ refreshed: 0, scheduled: 0 });
    expect(store.listDirtyNotes().map((n) => n.deletedAt)).toEqual([null]);
  });

  it('撤销只恢复本批移入回收站的卡片，之后被重新编辑过的保留字段不覆盖', () => {
    const { store, engine } = setup();
    const noteA = engine.createNote({ content: '重复', createdAt: BASE, attachmentIds: ['img-a'] });
    const noteB = engine.createNote({ content: '重复', createdAt: BASE, pinned: true });
    expect(scanDuplicateNotes(store).duplicateCount).toBe(1);
    const result = cleanupDuplicateNotes(store, engine, NOW);
    expect(result.ok).toBe(true);
    expect(result.undo?.keeperPatches).toHaveLength(1);
    expect(result.undo?.keeperPatches[0]?.id).toBe(noteB.id);
    expect(store.getNote(noteB.id)?.attachmentIds).toEqual(['img-a']);
    // 撤销前用户又手动改了保留卡片：撤销只恢复副本，不覆盖新字段
    engine.editNote(noteB.id, { attachmentIds: ['img-later'] });
    const restored = undoDuplicateNotes(store, engine, {
      ...result.undo!,
      duplicateIds: [noteA.id, noteB.id],
    });
    expect(restored).toEqual({ ok: true, restored: 1 });
    expect(store.getNote(noteA.id)?.deletedAt).toBeNull();
    expect(store.getNote(noteB.id)?.deletedAt).toBeNull();
    expect(store.getNote(noteB.id)?.attachmentIds).toEqual(['img-later']);
  });
});
