import { describe, expect, it } from 'vitest';
import { InMemoryStore } from '@note/sync';
import {
  BACKUP_EVERY_MS,
  MAX_PART_BYTES,
  backupDateOf,
  buildBackupParts,
  parseBackupParts,
  shouldRunWeeklyBackup,
  verifyBackupCounts,
  wordCountOf,
} from './backup.ts';

function makeStore(): InMemoryStore {
  const store = new InMemoryStore();
  store.putNote({
    id: 'n1',
    content: '第一条笔记 内容',
    createdAt: 1000,
    clientCreatedAt: 1000,
    updatedAt: 1000,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: ['a1'],
    serverRev: 2,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
  });
  store.putNote({
    id: 'n2',
    content: '回收站里的笔记',
    createdAt: 2000,
    clientCreatedAt: 2000,
    updatedAt: 2000,
    pinned: false,
    deletedAt: 2500,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
  });
  store.putSetting({ value: { theme: 'dark' }, serverRev: 3, dirty: false, localEditSeq: 0, pending: null });
  store.putMeta({ ...store.getMeta(), cursor: 12 });
  return store;
}

describe('每周逻辑备份：JSONL + gzip 分片与恢复校验', () => {
  it('生成当前状态快照（notes / revision / setting / attachments / changes 去重）并可往返解析', async () => {
    const store = makeStore();
    const built = await buildBackupParts(store, {
      exportedAt: '2026-12-19T00:00:00.000Z',
      attachmentMeta: () => ({ mime: 'image/png', bytes: 12, sha256: 'f'.repeat(64), thumbSha256: null }),
    });
    expect(built.parts.length).toBeGreaterThanOrEqual(1);
    for (const p of built.parts) expect(p.bytes).toBeLessThanOrEqual(MAX_PART_BYTES);
    expect(built.manifest.counts).toEqual({
      notes: 2,
      words: wordCountOf('第一条笔记 内容'),
      attachments: 1,
      lastSeq: 3,
      knowledgeBases: 0,
      docs: 0,
    });
    const parsed = await parseBackupParts(
      built.parts.map((p) => p.data),
      built.manifest,
    );
    expect(parsed.meta).toMatchObject({ version: 1, exportedAt: '2026-12-19T00:00:00.000Z', cursor: 12 });
    expect(parsed.notes.map((n) => n.id).sort()).toEqual(['n1', 'n2']);
    expect(parsed.revisions).toHaveLength(2);
    expect(parsed.settings[0]).toMatchObject({ value: { theme: 'dark' }, rev: 3 });
    expect(parsed.attachments[0]).toMatchObject({ id: 'a1', mime: 'image/png', noteId: 'n1' });
    expect(parsed.changes.map((c) => c.seq)).toEqual([1, 2, 3]);
    expect(parsed.changes.find((c) => c.entityId === 'n2')?.op).toBe('delete');
    expect(verifyBackupCounts(parsed, built.manifest).ok).toBe(true);
  });

  it('篡改分片或计数不一致会被拒绝', async () => {
    const store = makeStore();
    const built = await buildBackupParts(store);
    const tampered = built.parts.map((p) => p.data.slice());
    tampered[0]![0] = (tampered[0]![0]! + 1) & 0xff;
    await expect(parseBackupParts(tampered, built.manifest)).rejects.toThrow(/校验和/);

    const parsed = await parseBackupParts(
      built.parts.map((p) => p.data),
      built.manifest,
    );
    const wrong = { ...built.manifest, counts: { ...built.manifest.counts, notes: 99 } };
    expect(verifyBackupCounts(parsed, wrong)).toMatchObject({ ok: false });
    expect(verifyBackupCounts(parsed, wrong).mismatches.join()).toContain('notes');
  });

  it('每周节流与日期格式', () => {
    const base = { cursor: 0, pushLimit: 3, pullLimit: 50, pushStreak: 0, pullStreak: 0, lastSyncAt: null, lastMaintenanceAt: null };
    expect(shouldRunWeeklyBackup({ ...base, lastBackupAt: null }, 1000)).toBe(true);
    expect(shouldRunWeeklyBackup({ ...base, lastBackupAt: 1000 }, 1000 + BACKUP_EVERY_MS - 1)).toBe(false);
    expect(shouldRunWeeklyBackup({ ...base, lastBackupAt: 1000 }, 1000 + BACKUP_EVERY_MS)).toBe(true);
    expect(backupDateOf(new Date(2026, 11, 19, 10).getTime())).toBe('2026-12-19');
  });
});

describe('每周逻辑备份：知识库与文档行（ADR-0061）', () => {
  it('快照包含 kb / doc 行、文档附件归属 docId，旧 manifest 缺计数字段仍兼容', async () => {
    const store = makeStore();
    store.putKb({
      id: 'kb1', title: '研发', description: '', icon: '📘', sortOrder: 0, pinned: false,
      createdAt: 100, updatedAt: 150, deletedAt: null, serverRev: 2, dirty: false, localEditSeq: 0, neverSynced: false,
    });
    store.putDoc({
      id: 'd1', kbId: 'kb1', parentId: null, title: '总览', content: '正文', icon: null, sortOrder: 0,
      pinned: false, createdAt: 200, clientCreatedAt: 200, updatedAt: 300, deletedAt: null, conflictOf: null,
      attachmentIds: ['doc-img'], serverRev: 1, dirty: false, localEditSeq: 0, neverSynced: false,
    });
    const built = await buildBackupParts(store, {
      exportedAt: '2026-12-19T00:00:00.000Z',
      attachmentMeta: (id) =>
        id === 'doc-img'
          ? { mime: 'image/png', bytes: 9, sha256: 'b'.repeat(64), thumbSha256: null }
          : { mime: 'image/png', bytes: 12, sha256: 'f'.repeat(64), thumbSha256: null },
    });
    expect(built.manifest.counts).toMatchObject({ attachments: 2, knowledgeBases: 1, docs: 1 });
    const parsed = await parseBackupParts(built.parts.map((p) => p.data), built.manifest);
    expect(parsed.kbs).toHaveLength(1);
    expect(parsed.kbs[0]).toMatchObject({ id: 'kb1', title: '研发', rev: 2 });
    expect(parsed.docs).toHaveLength(1);
    expect(parsed.docs[0]).toMatchObject({ id: 'd1', kbId: 'kb1', parentId: null, attachmentIds: ['doc-img'], rev: 1 });
    expect(parsed.attachments.find((a) => a.id === 'doc-img')).toMatchObject({ noteId: null, docId: 'd1' });
    expect(verifyBackupCounts(parsed, built.manifest).ok).toBe(true);

    const legacy = { ...built.manifest, counts: { notes: 2, words: wordCountOf('第一条笔记 内容'), attachments: 2, lastSeq: 3 } } as unknown as typeof built.manifest;
    expect(verifyBackupCounts(parsed, legacy).ok).toBe(true);
  });
});
