import { describe, expect, it } from 'vitest';
import type { LocalNote } from '@note/sync';
import type { SnapshotData } from '../store/sqlite-protocol.ts';
import { normalizeOrigin, readDesktopToken, saveDesktopToken, clearDesktopToken } from '../api/desktopToken.ts';
import { mergeLocalIntoRemote } from './desktopMerge.ts';

function note(id: string, patch: Partial<LocalNote> = {}): LocalNote {
  return {
    id,
    content: `内容 ${id}`,
    createdAt: 1000,
    clientCreatedAt: 1000,
    updatedAt: 1000,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 0,
    dirty: true,
    localEditSeq: 1,
    neverSynced: true,
    ...patch,
  };
}

function snapshot(notes: LocalNote[], patch: Partial<SnapshotData> = {}): SnapshotData {
  const map: Record<string, LocalNote> = {};
  for (const n of notes) map[n.id] = n;
  return {
    notes: map,
    pending: {},
    setting: null,
    meta: { cursor: 0, pushLimit: 3, pullLimit: 50, pushStreak: 0, pullStreak: 0, lastSyncAt: null, lastBackupAt: null },
    ...patch,
  };
}

describe('桌面端服务器地址规范化与 token 存取', () => {
  it('地址去掉路径与尾部斜杠，只保留 protocol 与 host', () => {
    expect(normalizeOrigin('https://note.example.workers.dev/')).toBe('https://note.example.workers.dev');
    expect(normalizeOrigin('  https://note.example.workers.dev/prefix?x=1 ')).toBe('https://note.example.workers.dev');
    expect(normalizeOrigin('')).toBe('');
    expect(normalizeOrigin('not a url/')).toBe('not a url');
  });

  it('粘贴时漏掉协议：域名补 https，本机地址补 http', () => {
    expect(normalizeOrigin('note.example.workers.dev')).toBe('https://note.example.workers.dev');
    expect(normalizeOrigin('note.example.workers.dev/')).toBe('https://note.example.workers.dev');
    expect(normalizeOrigin('localhost:8787')).toBe('http://localhost:8787');
    expect(normalizeOrigin('127.0.0.1:8787/')).toBe('http://127.0.0.1:8787');
  });

  it('token 按服务器地址隔离，清除只影响该地址', () => {
    const mem = new Map<string, string>();
    const fake = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
    Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true });
    saveDesktopToken('https://a.example', 'token-a');
    saveDesktopToken('https://b.example/', 'token-b');
    expect(readDesktopToken('https://a.example/')).toBe('token-a');
    expect(readDesktopToken('https://b.example')).toBe('token-b');
    clearDesktopToken('https://a.example');
    expect(readDesktopToken('https://a.example')).toBeNull();
    expect(readDesktopToken('https://b.example')).toBe('token-b');
    expect(readDesktopToken('')).toBeNull();
  });
});

describe('首次连接合并本机卡片（mergeLocalIntoRemote）', () => {
  it('把本机独有的卡片带入远程库并标记为未同步，保留 id、时间与冲突关系', () => {
    const target = snapshot([note('remote-1', { serverRev: 4, dirty: false, neverSynced: false, localEditSeq: 5 })]);
    const source = snapshot(
      [
        note('local-1', { createdAt: 2000, clientCreatedAt: 2100, pinned: true, localEditSeq: 2 }),
        note('local-2', { createdAt: 3000, conflictOf: 'local-1', deletedAt: 3500, localEditSeq: 3 }),
      ],
      { setting: { value: { theme: 'dark' }, serverRev: 2, dirty: false, localEditSeq: 1, pending: null } },
    );
    const res = mergeLocalIntoRemote(target, source);
    expect(res.addedNotes).toBe(2);
    expect(res.addedSetting).toBe(true);
    expect(Object.keys(res.snapshot.notes).sort()).toEqual(['local-1', 'local-2', 'remote-1']);
    expect(res.snapshot.notes['remote-1']).toMatchObject({ serverRev: 4, dirty: false, localEditSeq: 5 });
    expect(res.snapshot.notes['local-1']).toMatchObject({
      createdAt: 2000,
      clientCreatedAt: 2100,
      pinned: true,
      serverRev: 0,
      dirty: true,
      neverSynced: true,
      localEditSeq: 6,
    });
    expect(res.snapshot.notes['local-2']).toMatchObject({ conflictOf: 'local-1', deletedAt: 3500, localEditSeq: 7 });
    expect(res.snapshot.setting).toMatchObject({ value: { theme: 'dark' }, serverRev: 0, dirty: true, pending: null });
    expect(res.snapshot.meta.cursor).toBe(0);
  });

  it('目标库已有的卡片不被覆盖，重复合并不新增', () => {
    const target = snapshot([note('same', { content: '云端版本', serverRev: 3, dirty: false, neverSynced: false })]);
    const source = snapshot([note('same', { content: '本机版本' }), note('fresh')]);
    const once = mergeLocalIntoRemote(target, source);
    expect(once.addedNotes).toBe(1);
    expect(once.snapshot.notes['same']?.content).toBe('云端版本');
    const twice = mergeLocalIntoRemote(once.snapshot, source);
    expect(twice.addedNotes).toBe(0);
    expect(twice.addedSetting).toBe(false);
  });

  it('目标库已有设置时不覆盖；不搬运源库 pending', () => {
    const target = snapshot([], {
      setting: { value: { theme: 'light' }, serverRev: 1, dirty: false, localEditSeq: 1, pending: null },
      pending: {
        'remote-9': {
          mutationId: 'm-1',
          noteId: 'remote-9',
          baseRev: 1,
          editSeq: 2,
          payload: { content: 'x', createdAt: 1, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] },
          createdAt: 1,
        },
      },
    });
    const source = snapshot([note('local-1', { localEditSeq: 9 })], {
      setting: { value: { theme: 'dark' }, serverRev: 2, dirty: true, localEditSeq: 2, pending: null },
      pending: {
        'local-1': {
          mutationId: 'm-local',
          noteId: 'local-1',
          baseRev: 0,
          editSeq: 9,
          payload: { content: 'x', createdAt: 1, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] },
          createdAt: 1,
        },
      },
    });
    const res = mergeLocalIntoRemote(target, source);
    expect(res.addedSetting).toBe(false);
    expect(res.snapshot.setting?.value).toEqual({ theme: 'light' });
    expect(Object.keys(res.snapshot.pending)).toEqual(['remote-9']);
    expect(res.snapshot.notes['local-1']?.localEditSeq).toBe(3);
  });
});