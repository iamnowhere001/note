import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { DEFAULT_META, InMemoryStore, type LocalNote } from '@note/sync';
import {
  importBackupIntoStore,
  inspectBackup,
  inspectBackupForImport,
  planBackupMerge,
  readBackupBundle,
  type AttachmentSaver,
} from './backupImport.ts';
import { sha256Hex } from './hash.ts';
import { parseBackupJson, type StoreSnapshot } from './snapshot.ts';

const NOW = new Date(2026, 11, 23, 10, 30, 0).getTime();
const enc = new TextEncoder();
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const PNG_BYTES_2 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9, 8, 7]);

function note(id: string, over: Partial<LocalNote> = {}): LocalNote {
  return {
    id,
    content: `笔记 ${id}`,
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
    ...over,
  };
}

function snapshotOf(notes: LocalNote[]): StoreSnapshot {
  return {
    v: 1,
    notes: Object.fromEntries(notes.map((n) => [n.id, n])),
    pending: {},
    setting: null,
    meta: { ...DEFAULT_META, cursor: 7 },
  };
}

function notesJsonText(notes: LocalNote[], exportedAt = new Date(NOW).toISOString()): string {
  return JSON.stringify(
    {
      app: 'note',
      schemaVersion: 1,
      exportedAt,
      notes,
      pending: {},
      setting: null,
      meta: { ...DEFAULT_META, cursor: 7 },
    },
    null,
    2,
  );
}

async function manifestText(notesJson: string, counts: Record<string, number>): Promise<string> {
  const sha = await sha256Hex(enc.encode(notesJson));
  return JSON.stringify({
    app: 'note',
    schemaVersion: 1,
    exportedAt: new Date(NOW).toISOString(),
    counts,
    files: ['manifest.json', 'notes.json'],
    sha256: { 'notes.json': sha },
  });
}

function makeZip(files: Array<{ path: string; text?: string; bytes?: Uint8Array; deflate?: boolean }>): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.path, 'utf8');
    const raw: Buffer = f.bytes ? Buffer.from(f.bytes) : Buffer.from(f.text ?? '', 'utf8');
    const method = f.deflate ? 8 : 0;
    const data: Buffer = f.deflate ? deflateRawSync(raw) : raw;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, eocd]));
}

describe('备份检查与预览', () => {
  const notes = [
    note('a', { content: '第三条 #工作 #记录', createdAt: new Date(2026, 11, 22, 9, 0).getTime(), attachmentIds: ['img-1'] }),
    note('b', { content: '第一条 #工作', createdAt: new Date(2026, 10, 1, 9, 0).getTime(), pinned: true }),
    note('c', { content: '旧笔记', createdAt: new Date(2026, 9, 1, 9, 0).getTime() }),
    note('d', { content: '回收站', createdAt: new Date(2026, 11, 20).getTime(), deletedAt: NOW, attachmentIds: ['trash-img'] }),
  ];

  it('ZIP 备份：核对 manifest 哈希与计数，汇总笔记/字数/标签/图片/时间范围与最近样例', async () => {
    const json = notesJsonText(notes);
    const manifest = await manifestText(json, { notes: 4, active: 3, deleted: 1, chars: 18, attachments: 1 });
    const zip = makeZip([
      { path: 'manifest.json', text: manifest },
      { path: 'notes.json', text: json, deflate: true },
      { path: 'attachments/img-1', bytes: PNG_BYTES },
    ]);
    const inspection = await inspectBackup(zip);
    expect(inspection.container).toBe('zip');
    expect(inspection.integrity).toBe('ok');
    expect(inspection.countsMatch).toBe(true);
    expect(inspection.schemaVersion).toBe(1);
    expect(inspection.exportedAt).toBe(NOW);
    expect(inspection.notes).toEqual({ total: 4, active: 3, trashed: 1 });
    expect(inspection.chars).toBe(18);
    expect(inspection.tags).toBe(2);
    expect(inspection.attachments).toEqual({ referenced: 1, bundled: 1, missing: 0 });
    expect(inspection.oldestAt).toBe(new Date(2026, 9, 1, 9, 0).getTime());
    expect(inspection.newestAt).toBe(new Date(2026, 11, 22, 9, 0).getTime());
    expect(inspection.preview).toHaveLength(3);
    expect(inspection.preview[0]!.content).toContain('第三条');
    expect(inspection.preview.every((p) => !p.content.includes('回收站'))).toBe(true);
  });

  it('JSON 备份：不含校验和与图片字节，缺失图片计数明确', async () => {
    const json = notesJsonText(notes);
    const inspection = await inspectBackup(json);
    expect(inspection.container).toBe('json');
    expect(inspection.integrity).toBe('none');
    expect(inspection.countsMatch).toBeNull();
    expect(inspection.attachments).toEqual({ referenced: 1, bundled: 0, missing: 1 });
  });

  it('manifest 缺失 / 损坏 / notes.json 被改动时给出正确校验状态', async () => {
    const json = notesJsonText(notes);
    const noManifest = makeZip([{ path: 'notes.json', text: json }]);
    expect((await inspectBackup(noManifest)).integrity).toBe('none');

    const manifest = await manifestText(json, { notes: 4, active: 3, deleted: 1, chars: 18, attachments: 1 });
    const tamperedJson = `${json} `;
    const tampered = makeZip([
      { path: 'manifest.json', text: manifest },
      { path: 'notes.json', text: tamperedJson },
    ]);
    const bad = await inspectBackup(tampered);
    expect(bad.integrity).toBe('mismatch');
    expect(bad.countsMatch).toBe(true);

    const wrongCounts = makeZip([
      { path: 'manifest.json', text: await manifestText(json, { notes: 99, active: 3, deleted: 1, chars: 18, attachments: 1 }) },
      { path: 'notes.json', text: json },
    ]);
    const badCounts = await inspectBackup(wrongCounts);
    expect(badCounts.integrity).toBe('mismatch');
    expect(badCounts.countsMatch).toBe(false);

    const brokenManifest = makeZip([
      { path: 'manifest.json', text: '{"app":"note","schemaVersion":1}' },
      { path: 'notes.json', text: json },
    ]);
    expect((await inspectBackup(brokenManifest)).integrity).toBe('mismatch');
  });

  it('无效文件与缺少 notes.json 的压缩包抛出中文错误', async () => {
    await expect(inspectBackup('{"v":1}')).rejects.toThrow('不是有效的 note 备份文件');
    await expect(inspectBackup('not json')).rejects.toThrow('不是有效的 note 备份文件');
    const emptyZip = makeZip([{ path: 'readme.txt', text: 'hi' }]);
    await expect(inspectBackup(emptyZip)).rejects.toThrow('压缩包里找不到 notes.json');
  });

  it('合并计划：按 id 与「创建时间 + 内容」去重、跳过回收站并保留笔记属性', () => {
    const existing = [
      note('a', { content: '已有' }),
      note('b-dup', { content: '同内容', createdAt: new Date(2026, 0, 1).getTime() }),
    ];
    const snapshot = snapshotOf([
      note('a', { content: '备份里的已有 id' }),
      note('b', { content: '同内容', createdAt: new Date(2026, 0, 1).getTime() }),
      note('d', {
        content: '新笔记',
        createdAt: new Date(2026, 11, 23, 9).getTime(),
        pinned: true,
        attachmentIds: ['img-1'],
      }),
      note('t', { content: '回收站笔记', deletedAt: NOW }),
    ]);
    const plan = planBackupMerge(snapshot, existing);
    expect(plan.add.map((n) => n.id)).toEqual(['d']);
    expect(plan.add[0]).toMatchObject({ pinned: true, attachmentIds: ['img-1'] });
    expect(plan.skippedExisting).toBe(1);
    expect(plan.skippedDuplicate).toBe(1);
    expect(plan.skippedTrashed).toBe(1);
  });

  it('选文件预览一次给出概要与本机合并数量', async () => {
    const json = notesJsonText([note('x', { content: '新笔记' }), note('y', { content: '已有' })]);
    const preview = await inspectBackupForImport(json, [note('y', { content: '已有' })]);
    expect(preview.inspection.notes.active).toBe(2);
    expect(preview.merge).toEqual({ add: 1, skippedExisting: 1, skippedDuplicate: 0, skippedTrashed: 0 });
  });
});

describe('备份导入：覆盖 / 合并与图片恢复', () => {
  function fakeSaver(): { saver: AttachmentSaver; puts: Array<{ id: string; kind: 'orig' | 'thumb' }> } {
    const puts: Array<{ id: string; kind: 'orig' | 'thumb' }> = [];
    return {
      puts,
      saver: {
        putBlob: async (id, kind) => {
          puts.push({ id, kind });
        },
        getBlob: async () => null,
      },
    };
  }

  function fakeStore(initial: LocalNote[]) {
    let notes = Object.fromEntries(initial.map((n) => [n.id, n]));
    return {
      importSnapshot: (snap: StoreSnapshot) => {
        notes = { ...snap.notes };
        return { notes: Object.keys(notes).length };
      },
      listNotes: () => Object.values(notes),
    };
  }

  function fakeEngine(created: Array<Record<string, unknown>>) {
    return {
      createNote: (input: Record<string, unknown>) => {
        created.push(input);
        return note(`new-${created.length}`, { content: String(input.content ?? '') });
      },
    };
  }

  it('覆盖导入：替换快照并把 ZIP 中可识别图片写回本机原图与缩略图', async () => {
    const snapshot = snapshotOf([
      note('a', { content: '三张图', attachmentIds: ['img-1', 'img-missing'] }),
      note('b', { content: '回收站图', deletedAt: NOW, attachmentIds: ['trash-img'] }),
    ]);
    const json = notesJsonText(Object.values(snapshot.notes));
    const manifest = await manifestText(json, { notes: 2, active: 1, deleted: 1, chars: 3, attachments: 1 });
    const zip = makeZip([
      { path: 'manifest.json', text: manifest },
      { path: 'notes.json', text: json },
      { path: 'attachments/img-1', bytes: PNG_BYTES },
      { path: 'attachments/trash-img', bytes: PNG_BYTES_2 },
      { path: 'attachments/not-image', bytes: new Uint8Array([1, 2, 3]) },
    ]);
    const bundle = await readBackupBundle(zip);
    expect([...bundle.attachments.keys()].sort()).toEqual(['img-1', 'trash-img']);
    const created: Array<Record<string, unknown>> = [];
    const { saver, puts } = fakeSaver();
    const store = fakeStore([note('old', { content: '本机旧笔记' })]);
    const res = await importBackupIntoStore({
      data: zip,
      mode: 'replace',
      store,
      engine: fakeEngine(created),
      saver,
    });
    expect(res).toEqual({ mode: 'replace', notes: 2, restoredImages: 1, missingImages: 1, skipped: 0, knowledgeBases: 0, documents: 0 });
    expect(store.listNotes().map((n) => n.id).sort()).toEqual(['a', 'b']);
    expect(created).toHaveLength(0);
    expect(puts).toEqual([
      { id: 'img-1', kind: 'orig' },
      { id: 'img-1', kind: 'thumb' },
    ]);
  });

  it('合并导入：保留本机笔记，只新增缺少笔记并恢复其引用图片', async () => {
    const snapshot = snapshotOf([
      note('a', { content: '本机已有', createdAt: 1, attachmentIds: ['img-a'] }),
      note('d', {
        content: '新增笔记',
        createdAt: new Date(2026, 11, 23, 9).getTime(),
        pinned: true,
        attachmentIds: ['img-1'],
      }),
      note('e', { content: '重复内容', createdAt: new Date(2026, 2, 1).getTime() }),
      note('t', { content: '回收站', deletedAt: NOW }),
    ]);
    const existing = [note('a', { content: '本机已有', createdAt: 1 }), note('dup', { content: '重复内容', createdAt: new Date(2026, 2, 1).getTime() })];
    const json = notesJsonText(Object.values(snapshot.notes));
    const manifest = await manifestText(json, { notes: 4, active: 3, deleted: 1, chars: 12, attachments: 2 });
    const zip = makeZip([
      { path: 'manifest.json', text: manifest },
      { path: 'notes.json', text: json },
      { path: 'attachments/img-1', bytes: PNG_BYTES },
      { path: 'attachments/img-a', bytes: PNG_BYTES_2 },
    ]);
    const created: Array<Record<string, unknown>> = [];
    const { saver, puts } = fakeSaver();
    const store = fakeStore(existing);
    const res = await importBackupIntoStore({
      data: zip,
      mode: 'merge',
      store,
      engine: fakeEngine(created),
      saver,
    });
    expect(res).toEqual({ mode: 'merge', notes: 1, restoredImages: 1, missingImages: 0, skipped: 2, knowledgeBases: 0, documents: 0 });
    expect(store.listNotes().map((n) => n.id).sort()).toEqual(['a', 'dup']);
    expect(created).toEqual([
      {
        content: '新增笔记',
        createdAt: new Date(2026, 11, 23, 9).getTime(),
        pinned: true,
        attachmentIds: ['img-1'],
        unlockAt: null,
      },
    ]);
    expect(puts).toEqual([
      { id: 'img-1', kind: 'orig' },
      { id: 'img-1', kind: 'thumb' },
    ]);
  });

  it('覆盖导入保留时间胶囊解锁时间；旧备份缺少 unlockAt 时仍能解析', () => {
    const capsule = note('cap', { content: '胶囊', unlockAt: new Date(2027, 0, 1).getTime() });
    const raw = JSON.stringify({ v: 1, notes: { cap: capsule }, pending: {}, setting: null, meta: {} });
    expect(parseBackupJson(raw).notes['cap']?.unlockAt).toBe(capsule.unlockAt);
    const legacy = JSON.stringify({ v: 1, notes: { a: { id: 'a', content: '旧笔记', createdAt: 1 } }, pending: {}, setting: null, meta: {} });
    expect(parseBackupJson(legacy).notes['a']?.unlockAt).toBeUndefined();
  });
});

describe('备份导入：知识库与文档段（ADR-0061）', () => {
  const kbJson = JSON.stringify({
    knowledgeBases: [
      { id: 'kb1', title: '研发', description: '', icon: '📘', sortOrder: 0, pinned: false, createdAt: 100, updatedAt: 100, deletedAt: null, serverRev: 4, dirty: false, localEditSeq: 3, neverSynced: false },
      { id: 'kb2', title: '产品', description: '', icon: null, sortOrder: 1, pinned: false, createdAt: 200, updatedAt: 200, deletedAt: null, serverRev: 1, dirty: false, localEditSeq: 0, neverSynced: false },
    ],
  });
  const docsJson = JSON.stringify({
    docs: [
      { id: 'd1', kbId: 'kb1', parentId: null, title: '总览', content: '正文', icon: null, sortOrder: 0, pinned: false, createdAt: 300, clientCreatedAt: 300, updatedAt: 350, deletedAt: null, conflictOf: null, attachmentIds: ['doc-img'], serverRev: 5, dirty: false, localEditSeq: 2, neverSynced: false },
      { id: 'd2', kbId: 'kb1', parentId: 'd1', title: '子文档', content: '子正文', icon: null, sortOrder: 1, pinned: false, createdAt: 400, clientCreatedAt: 400, updatedAt: 450, deletedAt: null, conflictOf: null, attachmentIds: [], serverRev: 2, dirty: false, localEditSeq: 0, neverSynced: false },
    ],
  });

  function makeDocsZip(notes: LocalNote[]): Uint8Array {
    return makeZip([
      { path: 'notes.json', text: notesJsonText(notes) },
      { path: 'knowledge-bases.json', text: kbJson },
      { path: 'docs.json', text: docsJson },
      { path: 'attachments/doc-img', bytes: PNG_BYTES },
    ]);
  }

  it('预览统计知识库 / 文档数，旧包（无文档段）为 0', async () => {
    const zip = makeDocsZip([note('a')]);
    const inspection = await inspectBackup(zip);
    expect(inspection.knowledgeBases).toBe(2);
    expect(inspection.docs).toBe(2);
    expect(inspection.attachments).toEqual({ referenced: 1, bundled: 1, missing: 0 });
    const legacy = await inspectBackup(notesJsonText([note('a')]));
    expect(legacy.knowledgeBases).toBe(0);
    expect(legacy.docs).toBe(0);
  });

  function makeDocsStore() {
    const inner = new InMemoryStore();
    return {
      importSnapshot: (snap: StoreSnapshot) => {
        for (const n of Object.values(snap.notes)) inner.putNote(n);
        return { notes: Object.keys(snap.notes).length };
      },
      listNotes: () => inner.listNotes(),
      listKbs: () => inner.listKbs(),
      listDocs: () => inner.listDocs(),
      resetDocsData: () => inner.resetDocsData(),
      putKb: (kb: Parameters<InMemoryStore['putKb']>[0]) => inner.putKb(kb),
      putDoc: (doc: Parameters<InMemoryStore['putDoc']>[0]) => inner.putDoc(doc),
      getKb: (id: string) => inner.getKb(id),
      getDoc: (id: string) => inner.getDoc(id),
    };
  }

  it('覆盖导入：清空旧文档并还原树与文档附件，标记为待同步新实体', async () => {
    const store = makeDocsStore();
    store.putKb({ id: 'old-kb', title: '旧库', description: '', icon: null, sortOrder: 0, pinned: false, createdAt: 1, updatedAt: 1, deletedAt: null, serverRev: 1, dirty: false, localEditSeq: 0, neverSynced: false });
    store.putDoc({ id: 'old-d', kbId: 'old-kb', parentId: null, title: '旧文档', content: '', icon: null, sortOrder: 0, pinned: false, createdAt: 1, clientCreatedAt: 1, updatedAt: 1, deletedAt: null, conflictOf: null, attachmentIds: [], serverRev: 1, dirty: false, localEditSeq: 0, neverSynced: false });
    const puts: string[] = [];
    const saver: AttachmentSaver = {
      putBlob: async (id) => {
        puts.push(id);
      },
      getBlob: async () => null,
    };
    const res = await importBackupIntoStore({
      data: makeDocsZip([note('a')]),
      mode: 'replace',
      store,
      engine: { createNote: () => note('x') },
      saver,
    });
    expect(res).toMatchObject({ mode: 'replace', notes: 1, knowledgeBases: 2, documents: 2, restoredImages: 1, missingImages: 0 });
    expect(store.listKbs().map((k) => k.id).sort()).toEqual(['kb1', 'kb2']);
    expect(store.listDocs().map((d) => d.id).sort()).toEqual(['d1', 'd2']);
    const d1 = store.getDoc('d1')!;
    expect(d1).toMatchObject({ serverRev: 0, dirty: true, neverSynced: true, localEditSeq: 0, parentId: null, attachmentIds: ['doc-img'] });
    expect(store.getDoc('d2')!.parentId).toBe('d1');
    expect(puts).toContain('doc-img');
  });

  it('覆盖导入旧包（无文档段）保留本机知识库与文档，只替换笔记（ADR-0061）', async () => {
    const store = makeDocsStore();
    store.putKb({ id: 'old-kb', title: '本机库', description: '', icon: null, sortOrder: 0, pinned: false, createdAt: 1, updatedAt: 1, deletedAt: null, serverRev: 1, dirty: false, localEditSeq: 0, neverSynced: false });
    store.putDoc({ id: 'old-d', kbId: 'old-kb', parentId: null, title: '本机文档', content: '本机内容', icon: null, sortOrder: 0, pinned: false, createdAt: 1, clientCreatedAt: 1, updatedAt: 1, deletedAt: null, conflictOf: null, attachmentIds: [], serverRev: 1, dirty: false, localEditSeq: 0, neverSynced: false });
    const res = await importBackupIntoStore({
      data: notesJsonText([note('a')]),
      mode: 'replace',
      store,
      engine: { createNote: () => note('x') },
      saver: { putBlob: async () => {}, getBlob: async () => null },
    });
    expect(res).toMatchObject({ mode: 'replace', notes: 1, knowledgeBases: 0, documents: 0 });
    expect(store.listNotes().map((n) => n.id)).toEqual(['a']);
    expect(store.getKb('old-kb')?.title).toBe('本机库');
    expect(store.getDoc('old-d')?.content).toBe('本机内容');
  });

  it('合并导入：只补缺失知识库与文档，已存在的跳过且不改本地内容', async () => {
    const store = makeDocsStore();
    store.putKb({ id: 'kb1', title: '本机标题', description: '', icon: null, sortOrder: 0, pinned: false, createdAt: 1, updatedAt: 999, deletedAt: null, serverRev: 9, dirty: false, localEditSeq: 7, neverSynced: false });
    const saver: AttachmentSaver = { putBlob: async () => {}, getBlob: async () => null };
    const res = await importBackupIntoStore({
      data: makeDocsZip([note('a', { attachmentIds: ['img-1'] })]),
      mode: 'merge',
      store,
      engine: { createNote: () => note('x') },
      saver,
    });
    expect(res).toMatchObject({ mode: 'merge', notes: 1, knowledgeBases: 1, documents: 2, restoredImages: 1 });
    expect(store.getKb('kb1')!.title).toBe('本机标题');
    expect(store.listKbs().map((k) => k.id).sort()).toEqual(['kb1', 'kb2']);
    const d2 = store.getDoc('d2')!;
    expect(d2.parentId).toBe('d1');
  });
});
