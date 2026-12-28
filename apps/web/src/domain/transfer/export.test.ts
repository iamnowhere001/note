import { describe, expect, it } from 'vitest';
import { DEFAULT_META, type LocalDoc, type LocalKb, type LocalNote } from '@note/sync';
import { backupFileName, buildExportFiles, exportCounts, exportZip, importBackup, monthKeyOf, renderMarkdownFiles } from './export.ts';
import { parseBackupJson, type StoreSnapshot } from './snapshot.ts';
import { LocalStorageNoteStore } from '../../store/store.ts';
import { readZip } from './zip.ts';

const NOW = new Date(2026, 11, 19, 16, 30, 0).getTime();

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

describe('导出 ZIP', () => {
  const notes = [
    note('a', { content: '十二月的笔记 #工作 #工作/记录', createdAt: new Date(2026, 11, 19, 9, 5).getTime(), attachmentIds: ['img-1'] }),
    note('b', { content: '十一月\n第二行', createdAt: new Date(2026, 10, 3, 20, 0).getTime() }),
    note('c', { content: '回收站里的笔记', createdAt: new Date(2026, 11, 1).getTime(), deletedAt: NOW }),
  ];

  it('包含 manifest / notes.json / 按月 Markdown，且文件可被读回', async () => {
    const files = await buildExportFiles(snapshotOf(notes), NOW);
    expect(files.map((f) => f.path)).toEqual([
      'manifest.json',
      'notes.json',
      'notes/2026-11.md',
      'notes/2026-12.md',
    ]);
    const zip = await exportZip(snapshotOf(notes), NOW);
    const read = readZip(zip);
    expect(read.map((f) => f.path)).toEqual(files.map((f) => f.path));
    const manifest = JSON.parse(new TextDecoder().decode(read[0]!.data)) as {
      schemaVersion: number;
      counts: Record<string, number>;
      sha256: Record<string, string>;
    };
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.counts).toEqual({ notes: 3, active: 2, deleted: 1, chars: 21, attachments: 1 });
    expect(manifest.sha256['notes.json']).toMatch(/^[0-9a-f]{64}$/);
  });

  it('Markdown 按本地月份分组，含时间、正文、标签与图片相对路径；不含已删除笔记', async () => {
    const md = renderMarkdownFiles(notes);
    const dec = new TextDecoder();
    const decFile = md.find((f) => f.path === 'notes/2026-12.md');
    expect(decFile).toBeDefined();
    const text = dec.decode(decFile!.data);
    expect(text).toContain('## 2026-12-19 09:05');
    expect(text).toContain('十二月的笔记 #工作 #工作/记录');
    expect(text).toContain('标签：#工作 #工作/记录');
    expect(text).toContain('![图片](attachments/img-1)');
    expect(text).not.toContain('回收站里的笔记');
    expect(monthKeyOf(new Date(2026, 0, 2).getTime())).toBe('2026-01');
  });

  it('附件可用时打包进 attachments/ 并写入 manifest 校验和', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    const files = await buildExportFiles(snapshotOf(notes), NOW, async (id) => (id === 'img-1' ? bytes : null));
    expect(files.map((f) => f.path)).toContain('attachments/img-1');
    const manifest = JSON.parse(new TextDecoder().decode(files[0]!.data)) as {
      files: string[];
      sha256: Record<string, string>;
    };
    expect(manifest.files).toContain('attachments/img-1');
    expect(manifest.sha256['attachments/img-1']).toMatch(/^[0-9a-f]{64}$/);
    const zip = await exportZip(snapshotOf(notes), NOW);
    expect(readZip(zip).some((f) => f.path === 'attachments/img-1')).toBe(false);
  });

  it('计数：字数只算未删除笔记且去空白', () => {
    expect(exportCounts(notes)).toEqual({ notes: 3, active: 2, deleted: 1, chars: 21, attachments: 1 });
    expect(backupFileName(NOW)).toBe('note-backup-2026-12-19.zip');
  });
});

describe('导入 JSON / ZIP 与导出→导入计数一致', () => {
  it('从导出的 ZIP 读回 notes.json 并恢复出相同快照', async () => {
    const notes = [note('a', { content: '第一条 #标签' }), note('b', { content: '第二条', pinned: true })];
    const original = snapshotOf(notes);
    const zip = await exportZip(original, NOW);
    const restored = importBackup(zip);
    expect(Object.keys(restored.notes).sort()).toEqual(['a', 'b']);
    expect(restored.notes['a']?.content).toBe('第一条 #标签');
    expect(restored.notes['b']?.pinned).toBe(true);
    expect(exportCounts(Object.values(restored.notes))).toEqual(exportCounts(notes));
  });

  it('兼容旧 JSON 备份（notes 为对象）与数组格式；无效内容抛出中文错误', async () => {
    const legacy = JSON.stringify({ v: 1, notes: { a: note('a') }, pending: {}, setting: null, meta: { cursor: 3 } });
    expect(parseBackupJson(legacy).notes['a']?.id).toBe('a');
    expect(() => parseBackupJson('{"notes": 3}')).toThrow('不是有效的 note 备份文件');
    expect(() => parseBackupJson('not json')).toThrow('不是有效的 note 备份文件');
    expect(() => importBackup(new Uint8Array([1, 2, 3]))).toThrow();
  });

  it('导入容错：带 BOM 的 JSON 可解析；缺字段的旧笔记补齐默认值而不是带病进入界面', () => {
    const raw =
      '\uFEFF' +
      JSON.stringify({
        notes: { a: { id: 'a', content: '旧笔记', createdAt: 1000, attachmentIds: ['x', 3], serverRev: -2 } },
        pending: {},
        setting: null,
        meta: {},
      });
    const snap = parseBackupJson(raw);
    expect(snap.notes['a']).toEqual({
      id: 'a',
      content: '旧笔记',
      createdAt: 1000,
      clientCreatedAt: 1000,
      updatedAt: 1000,
      pinned: false,
      deletedAt: null,
      conflictOf: null,
      attachmentIds: ['x'],
      serverRev: 0,
      dirty: false,
      localEditSeq: 0,
      neverSynced: false,
    });
  });

  it('导出→导入到全新本地库后笔记计数一致', async () => {
    const notes = [note('a', { content: '一' }), note('b', { content: '二', deletedAt: NOW })];
    const zip = await exportZip(snapshotOf(notes), NOW);
    const restored = importBackup(zip);
    const fresh = new LocalStorageNoteStore(`test.import.${Math.random()}`);
    const res = fresh.importSnapshot(restored);
    expect(res.notes).toBe(2);
    expect(fresh.listNotes()).toHaveLength(2);
    expect(fresh.listNotes().filter((n) => n.deletedAt === null)).toHaveLength(1);
  });
});

describe('导出 ZIP：知识库与文档（ADR-0061）', () => {
  const kb: LocalKb = {
    id: 'kb1', title: '研发', description: '', icon: null, sortOrder: 0, pinned: false,
    createdAt: NOW, updatedAt: NOW, deletedAt: null, serverRev: 2, dirty: false, localEditSeq: 0, neverSynced: false,
  };
  const root: LocalDoc = {
    id: 'd1', kbId: 'kb1', parentId: null, title: '架构', content: '# 架构', icon: null, sortOrder: 0,
    pinned: false, createdAt: NOW, clientCreatedAt: NOW, updatedAt: NOW, deletedAt: null, conflictOf: null,
    attachmentIds: [], serverRev: 1, dirty: false, localEditSeq: 0, neverSynced: false,
  };
  const child: LocalDoc = {
    ...root, id: 'd2', parentId: 'd1', title: '设计', content: '设计正文', attachmentIds: ['doc-img'],
  };

  it('包含 knowledge-bases.json / docs.json / 文档 Markdown 与文档附件，manifest 记录计数与哈希', async () => {
    const snapshot = snapshotOf([note('a', { attachmentIds: ['img-1'] })]);
    const files = await buildExportFiles(snapshot, NOW, async (id) => {
      if (id === 'doc-img') return new Uint8Array([1, 2, 3]);
      if (id === 'img-1') return new Uint8Array([4, 5]);
      return null;
    }, { kbs: [kb], docs: [root, child] });
    const paths = files.map((f) => f.path);
    expect(paths[0]).toBe('manifest.json');
    expect(paths).toContain('notes.json');
    expect(paths).toContain('knowledge-bases.json');
    expect(paths).toContain('docs.json');
    expect(paths).toContain('docs/研发/架构.md');
    expect(paths).toContain('docs/研发/架构/设计.md');
    expect(paths).toContain('attachments/doc-img');
    const manifest = JSON.parse(new TextDecoder().decode(files[0]!.data)) as {
      counts: Record<string, number>;
      sha256: Record<string, string>;
    };
    expect(manifest.counts).toMatchObject({ notes: 1, attachments: 2, knowledgeBases: 1, docs: 2 });
    expect(manifest.sha256['knowledge-bases.json']).toMatch(/[0-9a-f]{64}/);
    expect(manifest.sha256['docs/研发/架构/设计.md']).toMatch(/[0-9a-f]{64}/);
  });
});
