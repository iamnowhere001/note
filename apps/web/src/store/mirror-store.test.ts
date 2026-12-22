import { describe, expect, it } from 'vitest';
import { DEFAULT_META, type LocalNote } from '@note/sync';
import { MirrorNoteStore } from './mirror-store.ts';
import type { SnapshotData } from './sqlite-protocol.ts';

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

function snapshot(notes: LocalNote[]): SnapshotData {
  const map: Record<string, LocalNote> = {};
  for (const n of notes) map[n.id] = n;
  return { notes: map, pending: {}, setting: null, meta: { ...DEFAULT_META } };
}

class TestMirrorStore extends MirrorNoteStore {
  readonly kind = 'sqlite' as const;
  close(): void {}
}

describe('本地镜像只读快照复用（性能）', () => {
  it('未改动的卡片在多次只读快照中复用同一对象；写入只替换被改卡片', () => {
    const store = new TestMirrorStore(snapshot([note('a'), note('b')]));
    const first = store.listNotesReadonly();
    const second = store.listNotesReadonly();
    const a1 = first.find((n) => n.id === 'a');
    const a2 = second.find((n) => n.id === 'a');
    const b1 = first.find((n) => n.id === 'b');
    const b2 = second.find((n) => n.id === 'b');
    expect(a1).toBe(a2);
    expect(b1).toBe(b2);

    store.putNote({ ...note('a'), content: '改过的 a' });
    const third = store.listNotesReadonly();
    expect(third.find((n) => n.id === 'a')?.content).toBe('改过的 a');
    expect(third.find((n) => n.id === 'a')).not.toBe(a1);
    expect(third.find((n) => n.id === 'b')).toBe(b1);

    store.deleteNote('b');
    const fourth = store.listNotesReadonly();
    expect(fourth.map((n) => n.id)).toEqual(['a']);
    expect(fourth[0]).toBe(third.find((n) => n.id === 'a'));
  });

  it('只读快照返回新数组，调用方排序不影响后续视图；快照对象与内部镜像隔离', () => {
    const store = new TestMirrorStore(snapshot([note('a'), note('b')]));
    const first = store.listNotesReadonly();
    first.reverse();
    expect(store.listNotesReadonly().map((n) => n.id)).toEqual(['a', 'b']);

    const view = store.listNotesReadonly().find((n) => n.id === 'a')!;
    view.content = '外部误改';
    view.attachmentIds.push('外部误加');
    expect(store.getNote('a')?.content).toBe('内容 a');
    expect(store.getNote('a')?.attachmentIds).toEqual([]);
  });

  it('原有 listNotes() 仍返回彼此隔离的克隆，不共享只读快照对象', () => {
    const store = new TestMirrorStore(snapshot([note('a')]));
    const a = store.listNotes()[0]!;
    const b = store.listNotes()[0]!;
    expect(a).not.toBe(b);
    a.content = '调用方修改';
    expect(store.listNotes()[0]?.content).toBe('内容 a');
    expect(store.listNotesReadonly()[0]).toBe(store.listNotesReadonly()[0]);
  });

  it('卡片版本号只在卡片增删改/整库替换时递增，待同步队列与设置变更保持稳定', () => {
    const store = new TestMirrorStore(snapshot([note('a')]));
    const rev0 = store.noteRevision();
    store.putPending({ mutationId: 'm1', noteId: 'a', baseRev: 0, editSeq: 1, payload: note('a'), createdAt: 1 });
    store.putSetting({ value: { theme: 'dark' }, serverRev: 0, dirty: false, localEditSeq: 0, pending: null });
    store.putMeta({ ...DEFAULT_META, lastSyncAt: 123 });
    expect(store.noteRevision()).toBe(rev0);

    store.putNote({ ...note('a'), content: '改' });
    expect(store.noteRevision()).toBeGreaterThan(rev0);
    const rev1 = store.noteRevision();
    store.deleteNote('a');
    expect(store.noteRevision()).toBeGreaterThan(rev1);
    const rev2 = store.noteRevision();
    store.importSnapshot({ v: 1, ...snapshot([note('b')]) });
    expect(store.noteRevision()).toBeGreaterThan(rev2);
  });

  it('导入快照、重置与清空后旧只读快照全部失效', () => {
    const store = new TestMirrorStore(snapshot([note('a')]));
    const before = store.listNotesReadonly().find((n) => n.id === 'a')!;
    store.importSnapshot({ v: 1, ...snapshot([note('a', '新内容'), note('c')]) });
    const afterImport = store.listNotesReadonly();
    expect(afterImport.find((n) => n.id === 'a')?.content).toBe('新内容');
    expect(afterImport.find((n) => n.id === 'a')).not.toBe(before);
    expect(afterImport.map((n) => n.id)).toEqual(['a', 'c']);

    store.clearAll();
    expect(store.listNotesReadonly()).toEqual([]);
    store.putNote(note('d'));
    const afterPut = store.listNotesReadonly();
    expect(afterPut.map((n) => n.id)).toEqual(['d']);
    store.resetLocalData();
    expect(store.listNotesReadonly()).toEqual([]);
  });
});
