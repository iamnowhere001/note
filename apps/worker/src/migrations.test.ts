import { DatabaseSync } from 'node:sqlite';
import { SERVER_MIGRATIONS } from '@note/db';
import { describe, expect, it } from 'vitest';
import { NodeD1, rawAll } from './test/node-d1.ts';

function columnsOf(db: DatabaseSync, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((r) => r.name);
}

describe('服务端 0008 知识库文档迁移（ADR-0050）', () => {
  it('空库迁移到最新：建出 knowledge_bases / docs、索引与 attachments.doc_id', () => {
    const db = new NodeD1();
    db.migrate();
    const tables = new Set(rawAll<{ name: string }>(db, "SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => r.name));
    for (const t of ['knowledge_bases', 'docs']) expect(tables.has(t), t).toBe(true);

    expect(columnsOf(db.db, 'knowledge_bases')).toEqual(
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
      ]),
    );
    expect(columnsOf(db.db, 'docs')).toEqual(
      expect.arrayContaining([
        'id',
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
      ]),
    );
    expect(columnsOf(db.db, 'attachments')).toContain('doc_id');

    const indexes = new Set(rawAll<{ name: string }>(db, "SELECT name FROM sqlite_master WHERE type = 'index'").map((r) => r.name));
    for (const idx of ['idx_docs_trash', 'idx_kb_trash', 'idx_docs_kb', 'idx_attachments_gc']) {
      expect(indexes.has(idx), idx).toBe(true);
    }
    for (const idx of ['idx_kb_list', 'idx_docs_tree', 'idx_docs_updated', 'idx_attachments_doc']) {
      expect(indexes.has(idx), idx).toBe(false);
    }
  });

  it('0009 查询计划：文档域维护/清理查询命中新索引且无临时排序', () => {
    const db = new NodeD1();
    db.migrate();
    const plan = (sql: string): string =>
      (db.db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all() as Array<{ detail: string }>)
        .map((r) => r.detail)
        .join('\n');
    const kbTrash = plan('SELECT id FROM knowledge_bases WHERE deleted_at IS NOT NULL AND deleted_at < ? ORDER BY deleted_at ASC LIMIT ?');
    expect(kbTrash).toContain('USING INDEX idx_kb_trash');
    expect(kbTrash).not.toContain('TEMP B-TREE');
    const docsTrash = plan('SELECT id, attachments_json FROM docs WHERE deleted_at IS NOT NULL AND deleted_at < ? ORDER BY deleted_at ASC LIMIT ?');
    expect(docsTrash).toContain('USING INDEX idx_docs_trash');
    const docsByKb = plan('SELECT id, attachments_json FROM docs WHERE kb_id IN (?, ?)');
    expect(docsByKb).toContain('USING INDEX idx_docs_kb');
    const candidates = plan(
      'SELECT id FROM attachments WHERE note_id IS NULL AND doc_id IS NULL AND COALESCE(detached_at, created_at) < ? ORDER BY COALESCE(detached_at, created_at) ASC LIMIT ?',
    );
    expect(candidates).toContain('USING INDEX idx_attachments_gc');
    expect(candidates).not.toContain('TEMP B-TREE');
    const gcCols = (db.db.prepare('PRAGMA index_info(idx_attachments_gc)').all() as Array<{ name: string | null }>).map((r) => r.name);
    expect(gcCols).toEqual(['note_id', null, 'doc_id']);
    const remainingDocs = plan(
      'SELECT COUNT(*) AS n FROM docs d JOIN knowledge_bases k ON k.id = d.kb_id WHERE k.deleted_at IS NOT NULL AND k.deleted_at < ?',
    );
    expect(remainingDocs).toContain('idx_docs_kb');
  });

  it('新表约束与默认值：pinned 仅 0/1、changes 接受 kb/doc 实体、文档默认空标题与空正文', () => {
    const db = new NodeD1();
    db.migrate();
    db.db
      .prepare("INSERT INTO changes (entity_type, entity_id, op, rev, created_at) VALUES ('kb', 'k1', 'put', 1, 1)")
      .run();
    db.db
      .prepare("INSERT INTO changes (entity_type, entity_id, op, rev, created_at) VALUES ('doc', 'd1', 'put', 1, 1)")
      .run();
    db.db
      .prepare(
        "INSERT INTO docs (id, kb_id, created_at, client_created_at, updated_at, rev, last_device_id) VALUES ('d1', 'k1', 1, 1, 1, 1, 'dev')",
      )
      .run();
    const row = db.db.prepare("SELECT title, content, attachments_json, sort_order, pinned, rev FROM docs WHERE id = 'd1'").get();
    expect(row).toEqual({ title: '', content: '', attachments_json: '[]', sort_order: 0, pinned: 0, rev: 1 });
    expect(() =>
      db.db
        .prepare("INSERT INTO docs (id, kb_id, pinned, created_at, client_created_at, updated_at) VALUES ('bad', 'k1', 2, 1, 1, 1)")
        .run(),
    ).toThrow();
    expect(() =>
      db.db
        .prepare("INSERT INTO knowledge_bases (id, title, pinned, created_at, updated_at) VALUES ('bad', '库', 2, 1, 1)")
        .run(),
    ).toThrow();
  });

  it('0007 → 0008 升级保留旧卡片与附件，并追加文档表与 doc_id', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE _migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)');
    for (const m of SERVER_MIGRATIONS.slice(0, 7)) {
      db.exec('BEGIN IMMEDIATE');
      db.exec(m.sql);
      db.prepare('INSERT INTO _migrations (version, name, applied_at) VALUES (?, ?, ?)').run(m.version, m.name, 1);
      db.exec('COMMIT');
    }
    db.prepare("INSERT INTO notes (id, content, created_at, client_created_at, updated_at, last_device_id) VALUES ('n1', '旧卡片', 1, 1, 1, 'dev')").run();
    db.prepare(
      "INSERT INTO attachments (id, note_id, mime, bytes, sha256, created_at) VALUES ('a1', 'n1', 'image/png', 10, 'sha', 1)",
    ).run();

    const m8 = SERVER_MIGRATIONS[7]!;
    expect(m8.version).toBe(8);
    db.exec('BEGIN IMMEDIATE');
    db.exec(m8.sql);
    db.prepare('INSERT INTO _migrations (version, name, applied_at) VALUES (?, ?, ?)').run(m8.version, m8.name, 2);
    db.exec('COMMIT');

    expect(db.prepare("SELECT content FROM notes WHERE id = 'n1'").get()).toEqual({ content: '旧卡片' });
    expect(db.prepare("SELECT note_id, doc_id FROM attachments WHERE id = 'a1'").get()).toEqual({ note_id: 'n1', doc_id: null });
    db.prepare("INSERT INTO knowledge_bases (id, title, created_at, updated_at) VALUES ('k1', '读书', 1, 1)").run();
    expect(db.prepare("SELECT title FROM knowledge_bases WHERE id = 'k1'").get()).toEqual({ title: '读书' });
  });

  it('0008 → 0009 升级：保留知识库/文档/附件并切换文档域索引', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE _migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)');
    for (const m of SERVER_MIGRATIONS.slice(0, 8)) {
      db.exec('BEGIN IMMEDIATE');
      db.exec(m.sql);
      db.prepare('INSERT INTO _migrations (version, name, applied_at) VALUES (?, ?, ?)').run(m.version, m.name, 1);
      db.exec('COMMIT');
    }
    db.prepare("INSERT INTO knowledge_bases (id, title, created_at, updated_at) VALUES ('k1', '读书', 1, 1)").run();
    db.prepare(
      "INSERT INTO docs (id, kb_id, title, content, created_at, client_created_at, updated_at, last_device_id) VALUES ('d1', 'k1', '睡眠', '睡眠记录', 1, 1, 1, 'dev')",
    ).run();
    db.prepare(
      "INSERT INTO attachments (id, note_id, doc_id, mime, bytes, sha256, created_at) VALUES ('a1', NULL, 'd1', 'image/png', 10, 'sha', 1)",
    ).run();

    const m9 = SERVER_MIGRATIONS[8]!;
    expect(m9.version).toBe(9);
    db.exec('BEGIN IMMEDIATE');
    db.exec(m9.sql);
    db.prepare('INSERT INTO _migrations (version, name, applied_at) VALUES (?, ?, ?)').run(m9.version, m9.name, 2);
    db.exec('COMMIT');

    expect(db.prepare('SELECT content FROM docs WHERE id = ?').get('d1')).toEqual({ content: '睡眠记录' });
    expect(db.prepare('SELECT doc_id FROM attachments WHERE id = ?').get('a1')).toEqual({ doc_id: 'd1' });
    const indexes = new Set(
      (db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as Array<{ name: string }>).map((r) => r.name),
    );
    expect(indexes.has('idx_kb_trash')).toBe(true);
    expect(indexes.has('idx_docs_kb')).toBe(true);
    expect(indexes.has('idx_kb_list')).toBe(false);
    expect(indexes.has('idx_docs_tree')).toBe(false);
  });
});