/**
 * Worker 自迁移（Deploy to Cloudflare 一键部署不需要外部执行迁移）：
 * 每个 isolate 首次请求时检查 d1_migrations，缺哪条在一个 batch（事务）里执行并登记。
 * 与 `wrangler d1 migrations apply` 共用 d1_migrations 表（Wrangler 记录的是迁移文件名），可交替接手。
 */
import { SERVER_MIGRATION_FILES, SERVER_MIGRATIONS } from '@note/db';
import type { D1Database, D1PreparedStatement } from './types.ts';

const cache = new WeakMap<D1Database, Promise<void>>();

export function splitSqlStatements(sql: string): string[] {
  const withoutComments = sql
    .split('\n')
    .map((line) => line.replace(/--.*$/, ''))
    .join('\n');
  return withoutComments
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function appliedNames(db: D1Database): Promise<Set<string>> {
  const rows = await db.prepare('SELECT name FROM d1_migrations').all<{ name: string }>();
  return new Set(rows.results.map((r) => r.name));
}

async function migrate(db: D1Database): Promise<void> {
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)',
    )
    .run();
  let applied = await appliedNames(db);
  for (const m of SERVER_MIGRATIONS) {
    const name = SERVER_MIGRATION_FILES[m.version - 1];
    if (!name) throw new Error(`缺少迁移 ${m.version} 的文件名`);
    if (applied.has(name)) continue;
    const stmts: D1PreparedStatement[] = splitSqlStatements(m.sql).map((s) => db.prepare(s));
    stmts.push(db.prepare('INSERT INTO d1_migrations (name) VALUES (?)').bind(name));
    try {
      await db.batch(stmts);
    } catch (err) {
      // 两个 isolate 同时首请求：另一个已经迁移完就当作成功
      applied = await appliedNames(db);
      if (!applied.has(name)) throw err;
    }
  }
}

export function ensureSchema(db: D1Database): Promise<void> {
  let p = cache.get(db);
  if (!p) {
    p = migrate(db).catch((err: unknown) => {
      cache.delete(db);
      throw err;
    });
    cache.set(db, p);
  }
  return p;
}

/** 测试或诊断用：绕过缓存重新检查 */
export function resetSchemaCacheForTest(db: D1Database): void {
  cache.delete(db);
}
