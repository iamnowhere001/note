import { describe, expect, it } from 'vitest';
import { LATEST_LOCAL_SCHEMA_VERSION } from '@note/db';
import { DEFAULT_META, type DocPendingMutation, type LocalDoc, type LocalKb } from '@note/sync';
import { openSqliteWasm } from './wasm.ts';
import { LocalDb } from './local-db.ts';

const T = 1_700_000_000_000;

function kb(id: string, over: Partial<LocalKb> = {}): LocalKb {
  return {
    id,
    title: `知识库 ${id}`,
    description: '',
    icon: null,
    sortOrder: 0,
    pinned: false,
    createdAt: T,
    updatedAt: T,
    deletedAt: null,
    serverRev: 0,
    dirty: true,
    localEditSeq: 1,
    neverSynced: true,
    ...over,
  };
}

function doc(id: string, kbId: string, over: Partial<LocalDoc> = {}): LocalDoc {
  return {
    id,
    kbId,
    parentId: null,
    title: `文档 ${id}`,
    content: `正文 ${id}`,
    icon: null,
    sortOrder: 0,
    pinned: false,
    createdAt: T,
    clientCreatedAt: T,
    updatedAt: T,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 0,
    dirty: true,
    localEditSeq: 1,
    neverSynced: true,
    ...over,
  };
}

function docPending(entityId: string, over: Partial<DocPendingMutation> = {}): DocPendingMutation {
  return {
    mutationId: `m-${entityId}`,
    entityType: 'doc',
    entityId,
    baseRev: 0,
    editSeq: 1,
    kind: 'put',
    payload: {
      kbId: 'k1',
      parentId: null,
      title: '标题',
      content: '正文',
      icon: null,
      sortOrder: 0,
      pinned: false,
      createdAt: T,
      deletedAt: null,
      conflictOf: null,
      attachmentIds: [],
    },
    createdAt: T,
    ...over,
  };
}

async function openDb(): Promise<LocalDb> {
  return new LocalDb(await openSqliteWasm(':memory:'));
}

describe('LocalDb 文档域存储（DocsStore）', () => {
  it('知识库与文档往返，dirty 列表只返回待同步项并保持排序输入', async () => {
    const db = await openDb();
    db.putKb(kb('k1'));
    db.putKb(kb('k2', { dirty: false, serverRev: 1 }));
    expect(db.getKb('k1')).toEqual(kb('k1'));
    expect(db.listKbs().map((k) => k.id).sort()).toEqual(['k1', 'k2']);
    expect(db.listDirtyKbs().map((k) => k.id)).toEqual(['k1']);

    db.putDoc(doc('d1', 'k1', { sortOrder: 2 }));
    db.putDoc(doc('d2', 'k1', { dirty: false, serverRev: 1 }));
    expect(db.getDoc('d1')).toEqual(doc('d1', 'k1', { sortOrder: 2 }));
    expect(db.listDocs().map((d) => d.id).sort()).toEqual(['d1', 'd2']);
    expect(db.listDirtyDocs().map((d) => d.id)).toEqual(['d1']);

    db.putDoc({ ...doc('d1', 'k1'), title: '改后标题', dirty: false, serverRev: 2 });
    expect(db.getDoc('d1')?.title).toBe('改后标题');
    expect(db.listDirtyDocs()).toEqual([]);
    db.deleteDoc('d1');
    expect(db.getDoc('d1')).toBeNull();
    db.deleteKb('k1');
    expect(db.getKb('k1')).toBeNull();
  });

  it('文档写入维护 docs_fts：标题与去 Markdown 正文可检索，更新/删除清理旧行', async () => {
    const db = await openDb();
    db.putDoc(doc('d1', 'k1', { title: '睡眠记录', content: '# 昨晚\n今天**深度睡眠**不错' }));
    const before = db.exec.all<{ search_text: string }>(
      'SELECT f.search_text FROM docs_fts f JOIN docs d ON d.rowid = f.rowid WHERE d.id = ?',
      ['d1'],
    );
    expect(before).toHaveLength(1);
    expect(before[0]?.search_text).toContain('睡眠');
    expect(before[0]?.search_text).toContain('深度');
    expect(before[0]?.search_text).not.toContain('#');

    db.putDoc(doc('d1', 'k1', { title: '睡眠记录', content: '更新为运动计划' }));
    const after = db.exec.all<{ search_text: string }>(
      'SELECT f.search_text FROM docs_fts f JOIN docs d ON d.rowid = f.rowid WHERE d.id = ?',
      ['d1'],
    );
    expect(after).toHaveLength(1);
    expect(after[0]?.search_text).toContain('运动');
    expect(after[0]?.search_text).not.toContain('深度');

    db.deleteDoc('d1');
    const rows = db.exec.all<{ count: number }>('SELECT COUNT(*) AS count FROM docs_fts');
    expect(rows[0]?.count).toBe(0);
  });

  it('searchDocs 走 docs_fts + 后过滤：中文 1–2 字、标题与去 Markdown 正文可搜，已删文档/知识库与卡片筛选语法被排除', async () => {
    const db = await openDb();
    db.putKb(kb('k1', { title: '健康' }));
    db.putKb(kb('k2', { title: '已删库', deletedAt: T }));
    db.putDoc(doc('d1', 'k1', { title: '睡眠记录', content: '# 昨晚\n今天**深度睡眠**不错，睡眠 8 小时', updatedAt: 100 }));
    db.putDoc(doc('d2', 'k1', { title: '运动计划', content: '跑步 5 公里', updatedAt: 200 }));
    db.putDoc(doc('d3', 'k1', { title: '已删文档', content: '睡眠', deletedAt: T }));
    db.putDoc(doc('d4', 'k2', { title: '已删库文档', content: '睡眠' }));

    expect(db.searchDocs('眠').map((h) => h.doc.id)).toEqual(['d1']);
    expect(db.searchDocs('睡眠').map((h) => h.doc.id)).toEqual(['d1']);
    expect(db.searchDocs('深度睡眠').map((h) => h.doc.id)).toEqual(['d1']);
    expect(db.searchDocs('跑步').map((h) => h.doc.id)).toEqual(['d2']);
    expect(db.searchDocs('睡眠 跑步')).toEqual([]);
    expect(db.searchDocs('睡眠 #标签')).toEqual([]);
    expect(db.searchDocs('has:image 睡眠')).toEqual([]);
    expect(db.searchDocs('')).toEqual([]);

    db.putDoc(doc('d1', 'k1', { title: '睡眠记录', content: '改为运动与饮食', updatedAt: 300 }));
    expect(db.searchDocs('深度睡眠')).toEqual([]);
    expect(db.searchDocs('饮食').map((h) => h.doc.id)).toEqual(['d1']);
  });

  it('待发队列隔离 note 与 kb/doc 实体，delete 类型与 payload 往返保留', async () => {
    const db = await openDb();
    db.putPending({
      mutationId: 'note-m',
      noteId: 'same-id',
      baseRev: 1,
      editSeq: 1,
      payload: { content: '卡片', createdAt: T, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] },
      createdAt: T,
    });
    const docDel = docPending('same-id', { mutationId: 'doc-m', kind: 'delete', editSeq: 2 });
    db.putDocPending(docDel);
    expect(db.getPending('same-id')?.mutationId).toBe('note-m');
    expect(db.listPending().map((p) => p.mutationId)).toEqual(['note-m']);
    expect(db.getDocPending('same-id')).toEqual(docDel);
    expect(db.listDocPending()).toEqual([docDel]);

    const kbPut = docPending('k1', {
      mutationId: 'kb-m',
      entityType: 'kb',
      payload: { title: '库', description: '', icon: null, sortOrder: 0, pinned: false, createdAt: T, deletedAt: null },
    });
    db.putDocPending(kbPut);
    expect(db.listDocPending().map((p) => p.entityId).sort()).toEqual(['k1', 'same-id']);
    db.deleteDocPending('same-id');
    expect(db.getDocPending('same-id')).toBeNull();
    db.deleteDocPending('k1');
    expect(db.listDocPending()).toEqual([]);
  });

  it('local_meta 偏好键读写；resetDocsData 只清文档域；clearAll 连文档域与历史一起清空', async () => {
    const exec = await openSqliteWasm(':memory:');
    const db = new LocalDb(exec);
    db.putMeta(DEFAULT_META);
    db.putLocalMeta('docs_view_mode', 'tree');
    db.putLocalMeta('docs_tree_state:k1', '{"expanded":["d1"]}');
    expect(db.getLocalMeta('docs_view_mode')).toBe('tree');
    expect(db.getLocalMeta('missing')).toBeNull();
    db.putNote({
      id: 'n1',
      content: '卡片',
      createdAt: T,
      clientCreatedAt: T,
      updatedAt: T,
      pinned: false,
      deletedAt: null,
      conflictOf: null,
      attachmentIds: [],
      serverRev: 1,
      dirty: false,
      localEditSeq: 0,
      neverSynced: false,
    });
    db.putKb(kb('k1'));
    db.putDoc(doc('d1', 'k1'));
    db.putDocPending(docPending('d1'));
    db.recordDocHistory('d1', '文档 1', '旧正文', T);
    db.resetDocsData();
    expect(db.listKbs()).toEqual([]);
    expect(db.listDocs()).toEqual([]);
    expect(db.listDocPending()).toEqual([]);
    expect(db.getLocalMeta('docs_view_mode')).toBeNull();
    expect(db.getLocalMeta('schema_version')).toBe(String(LATEST_LOCAL_SCHEMA_VERSION));
    expect(db.getLocalMeta('sync_meta')).not.toBeNull();
    expect(() => new LocalDb(exec)).not.toThrow();
    expect(db.listDocHistory('d1')).toEqual([]);
    expect(db.listNotes().map((n) => n.id)).toEqual(['n1']);

    db.putKb(kb('k1'));
    db.putDoc(doc('d1', 'k1'));
    db.putDocPending(docPending('d1'));
    db.recordDocHistory('d1', '文档 1', '旧正文', T);
    db.clearAll();
    expect(db.listKbs()).toEqual([]);
    expect(db.listDocs()).toEqual([]);
    expect(db.listDocPending()).toEqual([]);
    expect(db.listDocHistory('d1')).toEqual([]);
    expect(db.listNotes()).toEqual([]);
  });
});

describe('LocalDb 本机文档历史规则（ADR-0052）', () => {
  it('内容相同不新增；60s 内覆盖最近一条；超过 60s 新增一条', async () => {
    const db = await openDb();
    db.recordDocHistory('d1', '基线', 'v1', T);
    expect(db.listDocHistory('d1')).toHaveLength(1);
    db.recordDocHistory('d1', '基线', 'v1', T + 10_000);
    expect(db.listDocHistory('d1')).toHaveLength(1);
    db.recordDocHistory('d1', '基线', 'v1.1', T + 30_000);
    let list = db.listDocHistory('d1');
    expect(list).toHaveLength(1);
    expect(list[0]?.content).toBe('v1.1');
    expect(list[0]?.savedAt).toBe(T + 30_000);
    db.recordDocHistory('d1', '基线', 'v2', T + 121_000);
    list = db.listDocHistory('d1');
    expect(list.map((e) => e.content)).toEqual(['v2', 'v1.1']);
    expect(list[0]?.savedAt).toBeGreaterThan(list[1]!.savedAt);
  });

  it('forceNew 在 60s 内也新增强制快照（恢复旧版本保留当前版本）', async () => {
    const db = await openDb();
    db.recordDocHistory('d1', '基线', 'v2', T);
    db.recordDocHistory('d1', '基线', 'v1', T + 5_000, { forceNew: true });
    expect(db.listDocHistory('d1').map((e) => e.content)).toEqual(['v1', 'v2']);
  });

  it('支持命名与单条删除，历史按文档隔离', async () => {
    const db = await openDb();
    db.recordDocHistory('d1', '标题', '正文一', T);
    db.recordDocHistory('d2', '另一篇', '正文二', T);
    const entry = db.listDocHistory('d1')[0]!;
    db.renameDocHistory(entry.id, '发布前版本');
    expect(db.listDocHistory('d1')[0]?.name).toBe('发布前版本');
    db.deleteDocHistory(entry.id);
    expect(db.listDocHistory('d1')).toEqual([]);
    expect(db.listDocHistory('d2')).toHaveLength(1);
  });

  it('超过 30 条按每 10 条留 1 稀疏化旧条；单篇超过 2MB 丢最旧直到不超限', async () => {
    const db = await openDb();
    for (let i = 0; i < 35; i += 1) {
      db.recordDocHistory('d1', `标题 ${i}`, `版本-${i}`, T + i * 61_000);
    }
    const sparse = db.listDocHistory('d1');
    expect(sparse.length).toBeLessThanOrEqual(30);
    expect(sparse.length).toBeGreaterThanOrEqual(10);
    expect(sparse[0]?.content).toBe('版本-34');
    expect(sparse[9]?.content).toBe('版本-25');
    expect(sparse.some((e) => e.content === '版本-0')).toBe(false);
    for (let i = 1; i < sparse.length; i += 1) {
      expect(sparse[i]!.savedAt).toBeLessThan(sparse[i - 1]!.savedAt);
    }

    const big = 'a'.repeat(400_000);
    for (let i = 0; i < 6; i += 1) {
      db.recordDocHistory('d2', '大文档', `${big}${i}`, T + i * 61_000);
    }
    const entries = db.listDocHistory('d2');
    expect(entries).toHaveLength(5);
    expect(entries[0]?.content.endsWith('5')).toBe(true);
  });
});