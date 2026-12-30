import { describe, expect, it } from 'vitest';
import { DEFAULT_META, type LocalNote } from '@note/sync';
import { exportZip } from './export.ts';
import { importBackupIntoStore, inspectBackup } from './backupImport.ts';
import { readZip, writeZip } from './zip.ts';
import { parseProgressJson, type ProgressStorage } from './progressBundle.ts';
import type { StoreSnapshot } from './snapshot.ts';

const NOW = new Date(2026, 11, 30, 9, 0, 0).getTime();

class MemoryStorage implements ProgressStorage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function note(id: string, content: string): LocalNote {
  return {
    id,
    content,
    createdAt: NOW,
    clientCreatedAt: NOW,
    updatedAt: NOW,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
  };
}

const SNAPSHOT: StoreSnapshot = {
  v: 1 as const,
  notes: { n1: note('n1', '第一条 #想法') },
  pending: {},
  setting: null,
  meta: { ...DEFAULT_META, cursor: 1 },
};

const PROGRESS_TEXT = JSON.stringify({
  app: 'note',
  schemaVersion: 1,
  exportedAt: new Date(NOW).toISOString(),
  learnProgress: { read: ['l1'], practiced: [] },
  learnDrafts: { 'note.learn.draft.l1': '草稿' },
  reviewSeen: { n1: ['2026-12-29'] },
  recallQuestions: [{ noteId: 'n1', text: '为什么会这样呢？', source: 'memo', createdAt: NOW, answeredAt: null }],
  recallEvents: [{ type: 'review_seen', date: '2026-12-29', at: NOW, noteId: 'n1' }],
  walkTrails: [{ endedAt: NOW, mode: 'random', steps: 1, noteIds: ['n1', 'n2'], tags: [] }],
});

describe('本机进度随导出与备份恢复（M172-02）', () => {
  it('带进度导出：ZIP 含 progress.json，manifest 记计数，导入预览识别并校验通过', async () => {
    const progress = parseProgressJson(PROGRESS_TEXT)!;
    const zip = await exportZip(SNAPSHOT, NOW, null, progress);
    const inspection = await inspectBackup(zip);
    expect(inspection.integrity).toBe('ok');
    expect(inspection.countsMatch).toBe(true);
    expect(inspection.progress).toEqual({ count: 6 });
  });

  it('覆盖恢复：备份内进度替换本机进度；旧包无进度时不改动本机进度', async () => {
    const zip = await exportZip(SNAPSHOT, NOW, null, parseProgressJson(PROGRESS_TEXT)!);
    const storage = new MemoryStorage();
    storage.setItem('note.learn.progress', JSON.stringify({ read: ['old'], practiced: [] }));
    let notes: Record<string, LocalNote> = { old: note('old', '旧') };
    const store = {
      importSnapshot: (snap: StoreSnapshot) => {
        notes = { ...snap.notes };
        return { notes: Object.keys(notes).length };
      },
      listNotes: () => Object.values(notes),
    };
    const engine = { createNote: (input: { content?: string }) => note('new', input.content ?? '') };
    await importBackupIntoStore({ data: zip, mode: 'replace', store, engine, progressStorage: storage });
    expect(JSON.parse(storage.getItem('note.learn.progress')!)).toEqual({ read: ['l1'], practiced: [] });
    expect(storage.getItem('note.learn.draft.l1')).toBe('草稿');
    expect(JSON.parse(storage.getItem('note.review.seen')!)).toEqual({ n1: ['2026-12-29'] });
    expect(JSON.parse(storage.getItem('note.recall.questions')!)).toHaveLength(1);
    expect(JSON.parse(storage.getItem('note.recall.events')!)).toHaveLength(1);
    expect(JSON.parse(storage.getItem('note.walk.trails')!)).toHaveLength(1);

    const legacyZip = await exportZip(SNAPSHOT, NOW, null, null);
    const legacyInspect = await inspectBackup(legacyZip);
    expect(legacyInspect.progress).toBeNull();
    expect(legacyInspect.integrity).toBe('ok');
    await importBackupIntoStore({ data: legacyZip, mode: 'replace', store, engine, progressStorage: storage });
    expect(JSON.parse(storage.getItem('note.learn.progress')!)).toEqual({ read: ['l1'], practiced: [] });
  });

  it('进度文件被篡改时完整性校验不通过', async () => {
    const zip = await exportZip(SNAPSHOT, NOW, null, parseProgressJson(PROGRESS_TEXT)!);
    const files = readZip(zip);
    const tampered = files.map((f) =>
      f.path === 'progress.json'
        ? { path: f.path, data: new TextEncoder().encode(PROGRESS_TEXT.replace('l1', 'l9')) }
        : f,
    );
    const badZip = writeZip(tampered, new Date(NOW));
    const inspection = await inspectBackup(badZip);
    expect(inspection.integrity).toBe('mismatch');
  });
});
