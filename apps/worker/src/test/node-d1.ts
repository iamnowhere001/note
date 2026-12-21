/** 测试用 D1 适配器：node:sqlite 内存库，语义对齐 Cloudflare D1（batch 原子、bind 链式、first/all/run） */
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { SERVER_MIGRATIONS, SERVER_MIGRATION_FILES, LATEST_SERVER_SCHEMA_VERSION } from '@note/db';
import type { D1Database, D1PreparedStatement, D1Result } from '../types.ts';

type Bound = null | number | bigint | string | Uint8Array;

function normalize(params: unknown[]): Bound[] {
  return params.map((p): Bound => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (p instanceof ArrayBuffer) return new Uint8Array(p);
    if (typeof p === 'number' || typeof p === 'bigint' || typeof p === 'string' || p instanceof Uint8Array) return p;
    throw new TypeError(`node-d1: 不支持的绑定类型 ${typeof p}`);
  });
}

class NodeStatement implements D1PreparedStatement {
  readonly sql: string;
  readonly params: unknown[];
  private readonly db: DatabaseSync;
  private readonly cache: Map<string, StatementSync>;

  constructor(db: DatabaseSync, sql: string, params: unknown[], cache: Map<string, StatementSync>) {
    this.db = db;
    this.sql = sql;
    this.params = params;
    this.cache = cache;
  }

  private stmt(): StatementSync {
    let s = this.cache.get(this.sql);
    if (!s) {
      s = this.db.prepare(this.sql);
      this.cache.set(this.sql, s);
    }
    return s;
  }

  bind(...values: unknown[]): D1PreparedStatement {
    return new NodeStatement(this.db, this.sql, values, this.cache);
  }

  async first<T = Record<string, unknown>>(col?: string): Promise<T | null> {
    const row = this.stmt().get(...normalize(this.params)) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (col !== undefined) return (row[col] ?? null) as T | null;
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const results = this.stmt().all(...normalize(this.params)) as T[];
    return { results, success: true, meta: { changes: 0, last_row_id: 0 } };
  }

  async run(): Promise<D1Result<unknown>> {
    const info = this.stmt().run(...normalize(this.params));
    return {
      results: [],
      success: true,
      meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
    };
  }
}

export class NodeD1 implements D1Database {
  readonly db: DatabaseSync;
  private readonly cache = new Map<string, StatementSync>();

  constructor(path = ':memory:') {
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA foreign_keys = OFF');
  }

  migrate(): void {
    this.db.exec('CREATE TABLE IF NOT EXISTS _migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)');
    const done = new Set(
      (this.db.prepare('SELECT version FROM _migrations').all() as Array<{ version: number }>).map((r) => r.version),
    );
    for (const m of SERVER_MIGRATIONS) {
      if (done.has(m.version)) continue;
      this.db.exec('BEGIN IMMEDIATE');
      try {
        this.db.exec(m.sql);
        this.db.prepare('INSERT INTO _migrations (version, name, applied_at) VALUES (?, ?, ?)').run(m.version, m.name, Date.now());
        this.db.exec('COMMIT');
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw err;
      }
    }
    if (SERVER_MIGRATIONS[SERVER_MIGRATIONS.length - 1]?.version !== LATEST_SERVER_SCHEMA_VERSION) {
      throw new Error('server migrations 配置错误');
    }
    // 模拟 wrangler d1 migrations apply 留下的记录表，Worker 自迁移据此跳过已应用项
    this.db.exec('CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)');
    const recorded = new Set(
      (this.db.prepare('SELECT name FROM d1_migrations').all() as Array<{ name: string }>).map((r) => r.name),
    );
    for (const m of SERVER_MIGRATIONS) {
      const name = SERVER_MIGRATION_FILES[m.version - 1];
      if (name && !recorded.has(name)) {
        this.db.prepare('INSERT INTO d1_migrations (name) VALUES (?)').run(name);
      }
    }
  }

  prepare(query: string): D1PreparedStatement {
    return new NodeStatement(this.db, query, [], this.cache);
  }

  async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    const results: D1Result<T>[] = [];
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const s of statements) {
        const ns = s as NodeStatement;
        if (!('sql' in ns)) throw new Error('node-d1: batch 只接受本适配器创建的语句');
        const info = ns['stmt']().run(...normalize(ns.params));
        results.push({
          results: [],
          success: true,
          meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
        } as D1Result<T>);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return results;
  }

  close(): void {
    this.db.close();
  }
}

export function freshDb(): NodeD1 {
  const db = new NodeD1();
  db.migrate();
  return db;
}

/** 测试里直接执行 SQL（断言/注入） */
export function rawSql(db: NodeD1, sql: string, ...params: Bound[]): void {
  db.db.prepare(sql).run(...params);
}

export function rawGet<T = Record<string, unknown>>(db: NodeD1, sql: string, ...params: Bound[]): T | undefined {
  return db.db.prepare(sql).get(...params) as T | undefined;
}

export function rawAll<T = Record<string, unknown>>(db: NodeD1, sql: string, ...params: Bound[]): T[] {
  return db.db.prepare(sql).all(...params) as T[];
}
