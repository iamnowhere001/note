/** 本地 schema 迁移：只增不改；版本记录在 local_meta.schema_version。 */
import { LOCAL_MIGRATIONS } from '@note/db';
import type { SqlExecutor } from './types.ts';

export interface LocalMigration {
  version: number;
  name: string;
  sql: string;
}

function hasTable(exec: SqlExecutor, name: string): boolean {
  const rows = exec.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", [name]);
  return rows.length > 0;
}

export function schemaVersion(exec: SqlExecutor): number {
  if (!hasTable(exec, 'local_meta')) return 0;
  const rows = exec.all<{ value: string }>('SELECT value FROM local_meta WHERE key = ?', ['schema_version']);
  const raw = rows[0]?.value;
  const v = raw === undefined ? 0 : Number(raw);
  return Number.isFinite(v) ? v : 0;
}

/** 从当前版本迁移到 migrations 中最新版本；每个迁移在独立事务里执行，失败回滚。 */
export function applyMigrations(exec: SqlExecutor, migrations: readonly LocalMigration[] = LOCAL_MIGRATIONS): number {
  let current = schemaVersion(exec);
  const ordered = [...migrations].sort((a, b) => a.version - b.version);
  for (const m of ordered) {
    if (m.version <= current) continue;
    exec.exec('BEGIN IMMEDIATE');
    try {
      exec.exec(m.sql);
      exec.run(
        "INSERT INTO local_meta(key, value) VALUES('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [String(m.version)],
      );
      exec.exec('COMMIT');
      current = m.version;
    } catch (err) {
      exec.exec('ROLLBACK');
      throw err;
    }
  }
  return current;
}
