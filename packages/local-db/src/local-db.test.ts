import { describe, expect, it } from 'vitest';
import { LOCAL_MIGRATIONS, LATEST_LOCAL_SCHEMA_VERSION } from '@note/db';
import {
  bruteMatches,
  normalizeText,
  parseSearchQuery,
  parseTags,
  tagNameKey,
  type SearchFilters,
} from '@note/core';
import { DEFAULT_META, type DocPendingMutation, type LocalDoc, type LocalKb, type LocalNote, type PendingMutation } from '@note/sync';
import { LocalDb } from './local-db.ts';
import { applyMigrations, schemaVersion, type LocalMigration } from './migrations.ts';
import { importLocalSnapshot, migrateFromLocalStorageRaw } from './migrate.ts';
import { StorageFullError, isStorageFullError, type SqlExecutor } from './types.ts';
import { openSqliteWasm } from './wasm.ts';

function note(id: string, over: Partial<LocalNote> = {}): LocalNote {
  const t = 1_700_000_000_000;
  return {
    id,
    content: `内容 ${id}`,
    createdAt: t,
    clientCreatedAt: t,
    updatedAt: t,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
    unlockAt: null,
    ...over,
  };
}

async function openDb(): Promise<LocalDb> {
  return new LocalDb(await openSqliteWasm(':memory:'));
}

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function bruteSearch(notes: LocalNote[], query: string): string[] {
  const f: SearchFilters = parseSearchQuery(query);
  if (f.terms.length === 0 && f.tag === null && !f.hasImage && !f.pinnedOnly && f.after === null && f.before === null) return [];
  let pool = notes.filter((n) => n.deletedAt === null);
  if (f.tag) {
    const raw = tagNameKey(f.tag.replace(/^#/, ''));
    const prefix = raw.endsWith('/*');
    const key = prefix ? raw.slice(0, -2) : raw;
    pool = pool.filter((n) =>
      parseTags(n.content).some((t) => (prefix ? t.key === key || t.key.startsWith(`${key}/`) : t.key === key)),
    );
  }
  if (f.hasImage) pool = pool.filter((n) => n.attachmentIds.length > 0);
  if (f.pinnedOnly) pool = pool.filter((n) => n.pinned);
  if (f.after !== null) {
    const after = f.after;
    pool = pool.filter((n) => startOfLocalDay(n.createdAt) >= after);
  }
  if (f.before !== null) {
    const before = f.before;
    pool = pool.filter((n) => startOfLocalDay(n.createdAt) < before + DAY_MS);
  }
  const hits: Array<{ id: string; score: number; createdAt: number }> = [];
  for (const n of pool) {
    if (!f.terms.every((t) => bruteMatches(n.content, t))) continue;
    let score = 0;
    for (const t of f.terms) {
      const re = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
      score += n.content.match(re)?.length ?? 0;
    }
    hits.push({ id: n.id, score, createdAt: n.createdAt });
  }
  return hits.sort((a, b) => b.score - a.score || b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1)).map((h) => h.id);
}

describe('本地存储配额错误识别', () => {
  it('识别 SQLITE_FULL、resultCode 13 与 QuotaExceededError，普通错误不误判', () => {
    expect(isStorageFullError(new StorageFullError())).toBe(true);
    expect(isStorageFullError({ resultCode: 13 })).toBe(true);
    expect(isStorageFullError({ name: 'QuotaExceededError' })).toBe(true);
    expect(isStorageFullError(new Error('SQLITE_FULL: database or disk is full'))).toBe(true);
    expect(isStorageFullError(new Error('SQLITE_ERROR: no such table'))).toBe(false);
    expect(isStorageFullError(null)).toBe(false);
  });
});

describe('LocalDb 迁移契约', () => {
  it('空库迁移到最新版本并建出全部本地表', async () => {
    const db = await openDb();
    expect(db.getSchemaVersion()).toBe(LATEST_LOCAL_SCHEMA_VERSION);
    const tables = db.exec.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => r.name);
    for (const t of ['notes', 'note_revisions', 'tags', 'note_tags', 'notes_fts', 'settings', 'local_meta', 'drafts', 'outbox', 'pending_mutations', 'attachments', 'review_seen', 'knowledge_bases', 'docs', 'docs_fts', 'doc_history']) {
      expect(tables, t).toContain(t);
    }
  });

  it('上一版（v1）→ 最新：保留旧数据并补齐 v2 列', async () => {
    const exec = await openSqliteWasm(':memory:');
    const v1 = LOCAL_MIGRATIONS[0] as LocalMigration;
    applyMigrations(exec, [v1]);
    expect(schemaVersion(exec)).toBe(1);
    exec.run(
      `INSERT INTO notes (id, content, created_at, client_created_at, updated_at, attachments_json, server_rev, dirty, local_edit_seq)
       VALUES ('old', '旧卡片 #历史', 1000, 1000, 1000, '[]', 3, 0, 0)`,
    );
    const version = applyMigrations(exec);
    expect(version).toBe(LATEST_LOCAL_SCHEMA_VERSION);
    expect(version).toBeGreaterThanOrEqual(2);
    const db = new LocalDb(exec);
    expect(db.getNote('old')?.content).toBe('旧卡片 #历史');
    expect(db.getNote('old')?.serverRev).toBe(3);
    const cols = exec.all<{ name: string }>('PRAGMA table_info(notes)').map((r) => r.name);
    expect(cols).toContain('never_synced');
    const settingCols = exec.all<{ name: string }>('PRAGMA table_info(settings)').map((r) => r.name);
    expect(settingCols).toEqual(expect.arrayContaining(['dirty', 'local_edit_seq', 'pending_json']));
  });

  it('迁移执行器按版本号追加新迁移（合成 v2 验证通用性）', async () => {
    const exec = await openSqliteWasm(':memory:');
    const v1 = LOCAL_MIGRATIONS[0] as LocalMigration;
    applyMigrations(exec, [v1]);
    const extra: LocalMigration = { version: 99, name: 'add-flag', sql: 'ALTER TABLE notes ADD COLUMN flag TEXT' };
    expect(applyMigrations(exec, [v1, extra])).toBe(99);
    const cols = exec.all<{ name: string }>('PRAGMA table_info(notes)').map((r) => r.name);
    expect(cols).toContain('flag');
  });

  it('迁移失败时回滚，不留下半截 schema 与版本号', async () => {
    const exec = await openSqliteWasm(':memory:');
    const v1 = LOCAL_MIGRATIONS[0] as LocalMigration;
    applyMigrations(exec, [v1]);
    const bad: LocalMigration = { version: 2, name: 'bad', sql: 'CREATE TABLE ok (id TEXT); THIS IS NOT SQL;' };
    expect(() => applyMigrations(exec, [v1, bad])).toThrow();
    expect(schemaVersion(exec)).toBe(1);
    const tables = exec.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => r.name);
    expect(tables).not.toContain('ok');
  });
});

describe('本地迁移 v7：知识库文档、docs_fts、doc_history 与 pending entity_type（ADR-0050）', () => {
  it('v6 升级到 v7：保留旧卡片与 pending，pending.entity_type 默认 note', async () => {
    const inner = await openSqliteWasm(':memory:');
    applyMigrations(inner, LOCAL_MIGRATIONS.slice(0, 6));
    expect(schemaVersion(inner)).toBe(6);
    inner.run(
      `INSERT INTO notes (id, content, created_at, client_created_at, updated_at, pinned, attachments_json, rev, last_device_id, server_rev, dirty, local_edit_seq)
       VALUES ('old', '旧卡片 #迁移', 1000, 1000, 1000, 0, '[]', 1, '', 1, 0, 0)`,
    );
    inner.run(
      `INSERT INTO pending_mutations (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind)
       VALUES ('pm-old', 'old', 1, 1, '{}', 1000, 'put')`,
    );
    expect(applyMigrations(inner)).toBe(9);
    expect(LATEST_LOCAL_SCHEMA_VERSION).toBe(9);
    const db = new LocalDb(inner);
    expect(db.getNote('old')?.content).toBe('旧卡片 #迁移');
    expect(db.listPending().map((p) => p.mutationId)).toEqual(['pm-old']);
    const pendingRow = inner.all<{ entity_type: string; kind: string }>(
      'SELECT entity_type, kind FROM pending_mutations WHERE mutation_id = ?',
      ['pm-old'],
    )[0];
    expect(pendingRow).toEqual({ entity_type: 'note', kind: 'put' });
  });

  it('v7 建出知识库/文档表、索引、doc_history 与 docs_fts（rowid 对齐 docs.rowid）', async () => {
    const db = await openDb();
    const docCols = db.exec.all<{ name: string }>('PRAGMA table_info(docs)').map((r) => r.name);
    expect(docCols).toEqual(
      expect.arrayContaining([
        'kb_id',
        'parent_id',
        'title',
        'content',
        'icon',
        'attachments_json',
        'sort_order',
        'pinned',
        'created_at',
        'client_created_at',
        'updated_at',
        'deleted_at',
        'conflict_of',
        'rev',
        'last_device_id',
        'server_rev',
        'dirty',
        'local_edit_seq',
        'never_synced',
      ]),
    );
    const kbCols = db.exec.all<{ name: string }>('PRAGMA table_info(knowledge_bases)').map((r) => r.name);
    expect(kbCols).toEqual(
      expect.arrayContaining([
        'id',
        'title',
        'description',
        'icon',
        'sort_order',
        'pinned',
        'created_at',
        'updated_at',
        'deleted_at',
        'rev',
        'last_device_id',
        'server_rev',
        'dirty',
        'local_edit_seq',
        'never_synced',
      ]),
    );
    expect(db.exec.all<{ name: string }>('PRAGMA table_info(doc_history)').map((r) => r.name)).toEqual(
      expect.arrayContaining(['id', 'doc_id', 'title', 'content', 'saved_at', 'name', 'bytes']),
    );
    expect(db.exec.all<{ name: string }>('PRAGMA table_info(attachments)').map((r) => r.name)).toContain('doc_id');
    const indexes = new Set(db.exec.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index'").map((r) => r.name));
    for (const idx of ['idx_kb_list', 'idx_kb_dirty', 'idx_docs_tree', 'idx_docs_dirty', 'idx_doc_history_doc']) {
      expect(indexes.has(idx), idx).toBe(true);
    }
    for (const idx of ['idx_docs_updated', 'idx_docs_trash', 'idx_docs_parent', 'idx_attachments_doc']) {
      expect(indexes.has(idx), idx).toBe(false);
    }

    db.exec.run(
      `INSERT INTO docs (id, kb_id, title, content, created_at, client_created_at, updated_at)
       VALUES ('d1', 'k1', '睡眠', '睡眠障碍的记录', 1, 1, 1)`,
    );
    const rowid = db.exec.all<{ rowid: number }>("SELECT rowid FROM docs WHERE id = 'd1'")[0]!.rowid;
    db.exec.run('INSERT INTO docs_fts(rowid, search_text) VALUES (?, ?)', [rowid, '睡眠 眠障 障碍 记录']);
    const hits = db.exec.all<{ rowid: number }>('SELECT rowid FROM docs_fts WHERE docs_fts MATCH ?', ['"睡眠"']);
    expect(hits.map((h) => h.rowid)).toEqual([rowid]);
  });
});

describe('本地迁移 v9：文档域索引重建与历史字节列（ADR-0054）', () => {
  it('v8 升级到 v9：回填 doc_history.bytes、保留知识库/文档/待发并切换索引', async () => {
    const inner = await openSqliteWasm(':memory:');
    applyMigrations(inner, LOCAL_MIGRATIONS.slice(0, 8));
    expect(schemaVersion(inner)).toBe(8);
    inner.run(
      `INSERT INTO knowledge_bases (id, title, description, created_at, updated_at)
       VALUES ('k1', '资料库', '', 1000, 1000)`,
    );
    inner.run(
      `INSERT INTO docs (id, kb_id, title, content, created_at, client_created_at, updated_at)
       VALUES ('d1', 'k1', '睡眠', '睡眠记录', 1000, 1000, 1000)`,
    );
    inner.run(
      `INSERT INTO doc_history (id, doc_id, title, content, saved_at, name)
       VALUES (7, 'd1', '标题', '正文一', 1000, '版本')`,
    );
    inner.run(
      `INSERT INTO pending_mutations (mutation_id, note_id, entity_type, base_rev, edit_seq, payload_json, created_at, kind)
       VALUES ('pm-doc', 'd1', 'doc', 0, 1, '{}', 1000, 'put')`,
    );
    expect(applyMigrations(inner)).toBe(9);
    expect(LATEST_LOCAL_SCHEMA_VERSION).toBe(9);
    const db = new LocalDb(inner);
    expect(db.getKb('k1')?.title).toBe('资料库');
    expect(db.getDoc('d1')?.content).toBe('睡眠记录');
    expect(db.getDocPending('d1')?.mutationId).toBe('pm-doc');
    const bytes = inner.all<{ bytes: number }>('SELECT bytes FROM doc_history WHERE id = 7')[0]?.bytes;
    expect(bytes).toBe(new TextEncoder().encode('标题正文一版本').length);
    const indexes = new Set(inner.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index'").map((r) => r.name));
    for (const idx of ['idx_kb_list', 'idx_kb_dirty', 'idx_docs_tree', 'idx_docs_dirty', 'idx_doc_history_doc']) {
      expect(indexes.has(idx), idx).toBe(true);
    }
    for (const idx of ['idx_docs_updated', 'idx_docs_trash', 'idx_docs_parent', 'idx_attachments_doc']) {
      expect(indexes.has(idx), idx).toBe(false);
    }
  });

  it('知识库/文档列表与脏队列查询计划命中排序索引，无临时 B-tree', async () => {
    const db = await openDb();
    const plan = (sql: string): string =>
      db.exec
        .all<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`)
        .map((r) => r.detail)
        .join('\n');
    const kbs = plan('SELECT * FROM knowledge_bases ORDER BY sort_order, created_at, id');
    expect(kbs).toContain('idx_kb_list');
    expect(kbs).not.toContain('TEMP B-TREE');
    const dirtyKbs = plan('SELECT * FROM knowledge_bases WHERE dirty = 1 ORDER BY local_edit_seq, updated_at');
    expect(dirtyKbs).toContain('idx_kb_dirty');
    expect(dirtyKbs).not.toContain('TEMP B-TREE');
    const docs = plan('SELECT * FROM docs ORDER BY kb_id, parent_id, sort_order, id');
    expect(docs).toContain('idx_docs_tree');
    expect(docs).not.toContain('TEMP B-TREE');
    const dirtyDocs = plan('SELECT * FROM docs WHERE dirty = 1 ORDER BY local_edit_seq, updated_at');
    expect(dirtyDocs).toContain('idx_docs_dirty');
    expect(dirtyDocs).not.toContain('TEMP B-TREE');
  });
});

describe('LocalDb 卡片 CRUD 与同步状态', () => {
  it('put/get/list/delete 往返保留全部字段；neverSynced 由 server_rev/dirty 推导', async () => {
    const db = await openDb();
    const local = note('a', {
      content: '本地新建 #工作',
      attachmentIds: ['img-1'],
      conflictOf: 'orig',
      serverRev: 0,
      dirty: true,
      localEditSeq: 1,
      neverSynced: true,
      pinned: true,
      deletedAt: 123,
    });
    db.putNote(local);
    expect(db.getNote('a')).toEqual(local);
    expect(db.getNote('a')?.neverSynced).toBe(true);

    const clean = note('b', { content: '云端卡片', serverRev: 5, dirty: false, neverSynced: false });
    db.putNote(clean);
    expect(db.getNote('b')).toEqual(clean);
    expect(db.listNotes().map((n) => n.id).sort()).toEqual(['a', 'b']);

    db.deleteNote('a');
    expect(db.getNote('a')).toBeNull();
    expect(db.listNotes().map((n) => n.id)).toEqual(['b']);
  });

  it('dirty 列表按 local_edit_seq 升序，干净卡片不出现', async () => {
    const db = await openDb();
    db.putNote(note('c', { dirty: true, localEditSeq: 5, serverRev: 1 }));
    db.putNote(note('a', { dirty: true, localEditSeq: 2, serverRev: 0, neverSynced: true }));
    db.putNote(note('b', { dirty: false, localEditSeq: 0 }));
    expect(db.listDirtyNotes().map((n) => n.id)).toEqual(['a', 'c']);
  });

  it('事务回滚：卡片、FTS 与标签索引一起回滚', async () => {
    const db = await openDb();
    db.putNote(note('keep', { content: '保留的睡眠记录' }));
    expect(() =>
      db.transaction(() => {
        db.putNote(note('temp', { content: '临时的睡眠记录 #临时标签' }));
        expect(db.getNote('temp')).not.toBeNull();
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(db.getNote('temp')).toBeNull();
    expect(db.searchNotes('睡眠').map((h) => h.note.id)).toEqual(['keep']);
    expect(db.listTags().map((t) => t.key)).not.toContain('临时标签');
  });

  it('更新正文会重写 FTS 与标签，删除卡片清理孤儿标签', async () => {
    const db = await openDb();
    db.putNote(note('a', { content: '旧词 #旧标签' }));
    db.putNote(note('a', { content: '新词 #新标签' }));
    expect(db.searchNotes('旧词')).toEqual([]);
    expect(db.searchNotes('新词').map((h) => h.note.id)).toEqual(['a']);
    expect(db.listTags()).toEqual([{ key: '新标签', name: '新标签', count: 1 }]);
    db.deleteNote('a');
    expect(db.listTags()).toEqual([]);
    expect(db.searchNotes('新词')).toEqual([]);
  });

  it('pending / setting / meta / drafts 往返；clearAll 清空业务数据', async () => {
    const db = await openDb();
    const p: PendingMutation = {
      mutationId: 'm1',
      noteId: 'a',
      baseRev: 2,
      editSeq: 3,
      payload: { content: 'x', createdAt: 1, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] },
      createdAt: 10,
    };
    db.putPending(p);
    expect(db.getPending('a')).toEqual(p);
    expect(db.listPending()).toEqual([p]);
    db.putPending({ ...p, mutationId: 'm2', editSeq: 4 });
    expect(db.listPending()).toHaveLength(1);
    db.deletePending('a');
    expect(db.getPending('a')).toBeNull();
    // 彻底删除待发（kind=delete）往返保留类型（ADR-0029）
    const del: PendingMutation = { ...p, mutationId: 'm3', kind: 'delete' };
    db.putPending(del);
    expect(db.getPending('a')).toEqual(del);
    db.deletePending('a');

    const setting = { value: { reviewCount: 5 }, serverRev: 2, dirty: true, localEditSeq: 7, pending: null };
    db.putSetting(setting);
    expect(db.getSetting()).toEqual(setting);

    const meta = { ...DEFAULT_META, cursor: 42, pushLimit: 2 };
    db.putMeta(meta);
    expect(db.getMeta()).toEqual(meta);

    db.putDraft('main', '未发送的草稿');
    expect(db.getDraft('main')).toBe('未发送的草稿');
    db.deleteDraft('main');
    expect(db.getDraft('main')).toBe('');

    db.putNote(note('a'));
    db.putMeta(meta);
    db.clearAll();
    expect(db.listNotes()).toEqual([]);
    expect(db.getMeta().cursor).toBe(0);
  });
});

describe('LocalDb 标签与 FTS 搜索对拍', () => {
  const fixed: LocalNote[] = [
    note('a', { content: '今天 睡眠障碍 又犯了 #健康', createdAt: 1000 }),
    note('b', { content: '睡眠和障碍是两件事', createdAt: 2000 }),
    note('c', { content: 'Sleep quality #健康 #健康/睡眠', createdAt: 3000, pinned: true }),
    note('d', { content: '带图的睡眠卡片', createdAt: 4000, attachmentIds: ['img'] }),
    note('e', { content: '已删除的睡眠卡片', createdAt: 5000, deletedAt: 6000 }),
  ];

  it('固定样例：FTS 召回 + 精确后过滤与暴力匹配一致', async () => {
    const db = await openDb();
    for (const n of fixed) db.putNote(n);
    for (const q of ['睡眠', '睡眠 障碍', 'sleep', '睡眠 #健康', '睡眠 #健康/*', 'has:image', 'is:pinned', '睡', '不存在的词']) {
      expect(db.searchNotes(q).map((h) => h.note.id), q).toEqual(bruteSearch(fixed, q));
    }
  });

  it('随机对拍：120 组查询结果集合与顺序完全一致', async () => {
    const db = await openDb();
    const alphabet = ['睡', '眠', '障', '碍', '好', '的', 'a', 'b', 'C', ' ', '，', '1', '_', '好', 'Ｓ', '#标签', '#标签/子'];
    let seed = 987654321;
    const rnd = () => {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      return seed;
    };
    const randText = (maxLen: number) => {
      let s = '';
      const len = 1 + (rnd() % maxLen);
      for (let i = 0; i < len; i += 1) s += alphabet[rnd() % alphabet.length];
      return s;
    };
    const notes: LocalNote[] = [];
    for (let i = 0; i < 30; i += 1) {
      const n = note(`n${i}`, {
        content: randText(16),
        createdAt: 100_000 + (rnd() % 5) * DAY_MS,
        pinned: rnd() % 5 === 0,
        deletedAt: rnd() % 9 === 0 ? 99_000 : null,
      });
      notes.push(n);
      db.putNote(n);
    }
    for (let round = 0; round < 120; round += 1) {
      const q = randText(4).replace(/^\s+|\s+$/g, '');
      expect(db.searchNotes(q).map((h) => h.note.id), `query=${JSON.stringify(q)}`).toEqual(bruteSearch(notes, q));
    }
    expect(normalizeText('ＡＢＣ')).toBe('abc');
  });
});

describe('localStorage 快照一次性迁移', () => {
  const raw = JSON.stringify({
    v: 1,
    notes: { a: note('a', { content: '旧数据 #迁移', dirty: true, serverRev: 0, neverSynced: true, localEditSeq: 1 }) },
    pending: {},
    setting: { value: { theme: 'dark' }, serverRev: 1, dirty: false, localEditSeq: 0, pending: null },
    meta: { cursor: 9 },
  });

  it('SQLite 为空时导入一次并保留原始 localStorage 文本', async () => {
    const db = await openDb();
    const first = migrateFromLocalStorageRaw(raw, db);
    expect(first).toEqual({ migrated: true, notes: 1 });
    expect(db.getNote('a')?.content).toBe('旧数据 #迁移');
    expect(db.searchNotes('迁移').map((h) => h.note.id)).toEqual(['a']);
    expect(db.getSetting()?.value).toEqual({ theme: 'dark' });
    expect(db.getMeta().cursor).toBe(9);
    expect(raw).toContain('旧数据');

    const second = migrateFromLocalStorageRaw(raw, db);
    expect(second.migrated).toBe(false);
  });

  it('无效 JSON 不抛错也不写入', async () => {
    const db = await openDb();
    expect(migrateFromLocalStorageRaw('{bad', db)).toEqual({ migrated: false, notes: 0 });
    expect(db.listNotes()).toEqual([]);
  });

  it('importLocalSnapshot 覆盖现有本地数据', async () => {
    const db = await openDb();
    db.putNote(note('old'));
    const res = importLocalSnapshot(db, { notes: { n1: note('n1'), n2: note('n2') } });
    expect(res.notes).toBe(2);
    expect(db.listNotes().map((n) => n.id).sort()).toEqual(['n1', 'n2']);
  });

  it('importLocalSnapshot 写入后重开本地库不重跑迁移、导入数据与搜索索引仍在', async () => {
    const exec = await openSqliteWasm(':memory:');
    const db = new LocalDb(exec);
    importLocalSnapshot(db, { notes: { n1: note('n1', { content: '导入卡片 睡眠' }) } });
    const reopened = new LocalDb(exec);
    expect(reopened.getSchemaVersion()).toBe(LATEST_LOCAL_SCHEMA_VERSION);
    expect(reopened.listNotes().map((n) => n.id)).toEqual(['n1']);
    expect(reopened.searchNotes('睡眠').map((h) => h.note.id)).toEqual(['n1']);
  });

  it('clearAll / resetLocalData 保留 schema 版本，重开本地库不重跑迁移', async () => {
    const exec = await openSqliteWasm(':memory:');
    const db = new LocalDb(exec);
    db.putNote(note('a'));
    db.clearAll();
    expect(db.getSchemaVersion()).toBe(LATEST_LOCAL_SCHEMA_VERSION);
    expect(() => new LocalDb(exec)).not.toThrow();
    db.resetLocalData();
    expect(db.getSchemaVersion()).toBe(LATEST_LOCAL_SCHEMA_VERSION);
    const reopened = new LocalDb(exec);
    expect(reopened.getSchemaVersion()).toBe(LATEST_LOCAL_SCHEMA_VERSION);
    expect(reopened.listNotes()).toEqual([]);
  });

  it('importLocalSnapshot 重建搜索与标签索引，清掉旧索引', async () => {
    const db = await openDb();
    db.putNote(note('old', { content: '旧卡片词 #旧标签' }));
    const res = importLocalSnapshot(db, {
      notes: {
        n1: note('n1', { content: '导入卡片 睡眠 #导入/标签' }),
        n2: note('n2', { content: '另一张 睡眠 #另一标签' }),
      },
    });
    expect(res.notes).toBe(2);
    expect(db.searchNotes('旧卡片词')).toEqual([]);
    expect(db.searchNotes('睡眠').map((h) => h.note.id).sort()).toEqual(['n1', 'n2']);
    expect(db.listTags().map((t) => t.key).sort()).toEqual(['另一标签', '导入/标签'].sort());
  });

  it('importLocalSnapshot 批量去重写入标签时保留最后一次出现的拼写', async () => {
    const db = await openDb();
    importLocalSnapshot(db, {
      notes: {
        n1: note('n1', { content: '甲 #Work' }),
        n2: note('n2', { content: '乙 #work' }),
        n3: note('n3', { content: '丙 #home' }),
      },
    });
    expect(db.listTags().find((t) => t.key === 'work')?.name).toBe('work');
    expect(db.listTags().find((t) => t.key === 'home')?.count).toBe(1);
  });

  it('importLocalSnapshot 只清笔记域：文档、文档待发与文档同步元数据保留（ADR-0061）', async () => {
    const db = await openDb();
    const T = 1_700_000_000_000;
    const kb: LocalKb = {
      id: 'kb1', title: '知识库', description: '', icon: null, sortOrder: 0, pinned: false,
      createdAt: T, updatedAt: T, deletedAt: null, serverRev: 1, dirty: false, localEditSeq: 0, neverSynced: false,
    };
    const doc: LocalDoc = {
      id: 'd1', kbId: 'kb1', parentId: null, title: '标题', content: '正文', icon: null, sortOrder: 0,
      pinned: false, createdAt: T, clientCreatedAt: T, updatedAt: T, deletedAt: null, conflictOf: null,
      attachmentIds: [], serverRev: 1, dirty: false, localEditSeq: 0, neverSynced: false,
    };
    const pending: DocPendingMutation = {
      mutationId: 'm-d1', entityType: 'doc', entityId: 'd1', baseRev: 1, editSeq: 1, kind: 'put',
      payload: {
        kbId: 'kb1', parentId: null, title: '标题', content: '正文', icon: null, sortOrder: 0,
        pinned: false, createdAt: T, deletedAt: null, conflictOf: null, attachmentIds: [],
      },
      createdAt: T,
    };
    db.putKb(kb);
    db.putDoc(doc);
    db.putDocPending(pending);
    db.putLocalMeta('docs_snapshot_done', '1');
    db.recordDocHistory('d1', '标题', '正文', T);
    db.putNote(note('old'));
    db.putMeta({ ...DEFAULT_META, cursor: 5 });

    importLocalSnapshot(db, { notes: { n1: note('n1') }, meta: { ...DEFAULT_META, cursor: 9 } });

    expect(db.listNotes().map((n) => n.id)).toEqual(['n1']);
    expect(db.getKb('kb1')).toEqual(kb);
    expect(db.getDoc('d1')).toEqual(doc);
    expect(db.getDocPending('d1')).toEqual(pending);
    expect(db.getLocalMeta('docs_snapshot_done')).toBe('1');
    expect(db.listDocHistory('d1')).toHaveLength(1);
    expect(db.getMeta().cursor).toBe(9);

    db.clearAll();
    expect(db.listKbs()).toEqual([]);
    expect(db.listDocs()).toEqual([]);
    expect(db.getLocalMeta('docs_snapshot_done')).toBeNull();
  });

  it('更新卡片只清理自己旧标签，不误删其他卡片共享的标签', async () => {
    const db = await openDb();
    db.putNote(note('a', { content: '甲 #共享 #旧标签' }));
    db.putNote(note('b', { content: '乙 #共享' }));
    db.putNote(note('a', { content: '甲 #共享 #新标签' }));
    expect(db.listTags().map((t) => t.key).sort()).toEqual(['共享', '新标签'].sort());
    db.deleteNote('b');
    expect(db.listTags().map((t) => t.key).sort()).toEqual(['共享', '新标签'].sort());
    db.deleteNote('a');
    expect(db.listTags()).toEqual([]);
  });
});

describe('数据库索引与写入热路径（M48-01 / ADR-0031）', () => {
  function spyExec(inner: SqlExecutor, calls: string[]): SqlExecutor {
    const out: SqlExecutor = {
      exec: (sql) => {
        calls.push(sql);
        inner.exec(sql);
      },
      all: (sql, params) => {
        calls.push(sql);
        return inner.all(sql, params);
      },
      run: (sql, params) => {
        calls.push(sql);
        return inner.run(sql, params);
      },
    };
    if (inner.allArrays) {
      const allArrays = inner.allArrays.bind(inner);
      out.allArrays = (sql, params) => {
        calls.push(sql);
        return allArrays(sql, params);
      };
    }
    if (inner.close) out.close = () => inner.close?.();
    return out;
  }

  it('v5 升级到最新保留数据并重建时间线 / 脏队列 / 待发实体唯一索引', async () => {
    const inner = await openSqliteWasm(':memory:');
    applyMigrations(inner, LOCAL_MIGRATIONS.slice(0, 5));
    expect(schemaVersion(inner)).toBe(5);
    inner.run(
      `INSERT INTO notes (id, content, created_at, client_created_at, updated_at, pinned, attachments_json, rev, last_device_id, server_rev, dirty, local_edit_seq)
       VALUES ('old', '旧卡片 #迁移', 1000, 1000, 1000, 0, '[]', 1, '', 1, 0, 0)`,
    );
    inner.run(
      `INSERT INTO pending_mutations (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind)
       VALUES ('pm-old', 'old', 1, 1, '{}', 1000, 'put')`,
    );
    const db = new LocalDb(inner);
    expect(db.getSchemaVersion()).toBe(LATEST_LOCAL_SCHEMA_VERSION);
    expect(db.getNote('old')?.content).toBe('旧卡片 #迁移');
    expect(db.listPending().map((p) => p.mutationId)).toEqual(['pm-old']);
    const names = new Set(db.exec.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index'").map((r) => r.name));
    expect(names.has('idx_notes_timeline')).toBe(true);
    expect(names.has('idx_pending_mutations_note')).toBe(false);
    expect(names.has('idx_pending_mutations_entity')).toBe(true);
    expect(names.has('idx_notes_created')).toBe(false);
    // 同一卡片第二条待发违反唯一索引（upsert 会先删后插，直接插入才应失败）
    expect(() =>
      db.exec.run(
        `INSERT INTO pending_mutations (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind)
         VALUES ('pm-dup', 'old', 1, 2, '{}', 2000, 'put')`,
      ),
    ).toThrow();
  });

  it('仅改置顶 / 同步元数据时不重建 FTS 与标签索引，正文变化才重建', async () => {
    const calls: string[] = [];
    const db = new LocalDb(spyExec(await openSqliteWasm(':memory:'), calls));
    db.putNote(note('a', { content: '原文 睡眠 #标签' }));
    calls.length = 0;
    db.putNote(note('a', { content: '原文 睡眠 #标签', pinned: true, serverRev: 2 }));
    expect(db.getNote('a')?.pinned).toBe(true);
    expect(calls.some((sql) => /INSERT INTO notes_fts|DELETE FROM notes_fts|notes_fts\(|INTO note_tags|INTO tags/.test(sql))).toBe(false);
    expect(db.searchNotes('睡眠').map((h) => h.note.id)).toEqual(['a']);
    expect(db.listTags().map((t) => t.key)).toEqual(['标签']);

    calls.length = 0;
    db.putNote(note('a', { content: '改后 睡眠 #新标签', pinned: true, serverRev: 2 }));
    expect(calls.some((sql) => sql.includes('notes_fts'))).toBe(true);
    expect(db.searchNotes('改后').map((h) => h.note.id)).toEqual(['a']);
    expect(db.listTags().map((t) => t.key)).toEqual(['新标签']);
  });

  it('文档历史普通保存只读最新一条与汇总大小，不读取该文档全部历史行', async () => {
    const calls: string[] = [];
    const db = new LocalDb(spyExec(await openSqliteWasm(':memory:'), calls));
    for (let i = 0; i < 4; i += 1) db.recordDocHistory('d1', '标题', `大正文-${i}-${'a'.repeat(2000)}`, 1000 + i * 61_000);
    calls.length = 0;
    db.recordDocHistory('d1', '标题', `新正文-${'b'.repeat(2000)}`, 500_000);
    const selects = calls.filter((sql) => /^\s*SELECT/i.test(sql) && sql.includes('doc_history'));
    expect(selects.length).toBeLessThanOrEqual(2);
    expect(selects.some((sql) => /LIMIT 1/i.test(sql))).toBe(true);
    expect(selects.some((sql) => /COUNT\(\*\)/i.test(sql) && /SUM\(bytes\)/i.test(sql))).toBe(true);
    expect(selects.every((sql) => !/SELECT \*/i.test(sql))).toBe(true);
    expect(db.listDocHistory('d1')).toHaveLength(5);
    calls.length = 0;
    db.listDocHistory('d1', 2);
    expect(calls.some((sql) => /LIMIT \?/i.test(sql) && sql.includes('doc_history'))).toBe(true);
  });
});

describe('LocalDb 批量写入与保存点复用', () => {
  it('runBatch 整批一次外层事务，逐条失败回滚自身且不影响其他操作', async () => {
    const inner = await openSqliteWasm(':memory:');
    let ftsInserts = 0;
    const exec: SqlExecutor = {
      exec: (sql) => inner.exec(sql),
      all: (sql, params) => inner.all(sql, params),
      allArrays: inner.allArrays ? (sql, params) => inner.allArrays!(sql, params) : undefined,
      run: (sql, params) => {
        if (sql.includes('INSERT INTO notes_fts')) {
          ftsInserts += 1;
          if (ftsInserts === 2) throw new Error('模拟写入失败');
        }
        return inner.run(sql, params);
      },
    } as SqlExecutor;
    const db = new LocalDb(exec);
    const results = db.runBatch([
      () => db.putNote(note('a', { content: '正常 A' })),
      () => db.putNote(note('b', { content: '坏卡片 #坏标签' })),
      () => db.putNote(note('c', { content: '正常 C #好标签' })),
    ]);
    expect(results.map((r) => r.ok)).toEqual([true, false, true]);
    expect(db.listNotes().map((n) => n.id).sort()).toEqual(['a', 'c']);
    expect(db.getNote('b')).toBeNull();
    expect(db.listTags().map((t) => t.key)).toEqual(['好标签']);
  });

  it('runBatch 单条不额外包外层，嵌套保存点名称按深度复用', async () => {
    const calls: string[] = [];
    const spy = (inner: SqlExecutor): SqlExecutor => {
      const out: SqlExecutor = {
        exec: (sql) => {
          calls.push(sql);
          inner.exec(sql);
        },
        all: (sql, params) => {
          calls.push(sql);
          return inner.all(sql, params);
        },
        run: (sql, params) => {
          calls.push(sql);
          return inner.run(sql, params);
        },
      };
      if (inner.allArrays) {
        const allArrays = inner.allArrays.bind(inner);
        out.allArrays = (sql, params) => {
          calls.push(sql);
          return allArrays(sql, params);
        };
      }
      if (inner.close) out.close = () => inner.close?.();
      return out;
    };
    const db = new LocalDb(spy(await openSqliteWasm(':memory:')));
    calls.length = 0;
    db.runBatch([() => db.putNote(note('single'))]);
    const sp = calls.filter((sql) => /^(?:SAVEPOINT|RELEASE|ROLLBACK)/.test(sql));
    expect(sp).toEqual(['SAVEPOINT note_sp_0', 'RELEASE note_sp_0']);
    calls.length = 0;
    const results = db.runBatch([
      () => db.putNote(note('a')),
      () => db.putNote(note('b')),
      () => db.putNote(note('c')),
    ]);
    expect(results.every((r) => r.ok)).toBe(true);
    const names = calls
      .filter((sql) => /^(?:SAVEPOINT|RELEASE)/.test(sql))
      .map((sql) => sql.split(' ')[1]);
    expect(new Set(names)).toEqual(new Set(['note_sp_0', 'note_sp_1']));
  });

  it('runBatch 中一条抛错继续执行后续任务，且嵌套事务回滚仍生效', async () => {
    const db = await openDb();
    const results = db.runBatch<number | void>([
      () => db.transaction(() => {
        db.putNote(note('tmp', { content: '临时卡' }));
        throw new Error('inner boom');
      }),
      () => db.putNote(note('keep', { content: '保留卡' })),
      () => db.getNote('keep')?.content.length,
    ]);
    expect(results[0]).toMatchObject({ ok: false });
    expect(results[1]).toEqual({ ok: true, value: undefined });
    expect(results[2]).toEqual({ ok: true, value: 3 });
    expect(db.listNotes().map((n) => n.id)).toEqual(['keep']);
  });
});
