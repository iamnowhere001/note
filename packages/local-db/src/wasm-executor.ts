/** sqlite-wasm 的 oo1 DB → SqlExecutor（不静态依赖 sqlite-wasm，便于 Web 端按需加载）。 */
import { StorageFullError, isStorageFullError, type SqlExecutor, type SqlValue } from './types.ts';

export interface WasmStmtLike {
  bind(params: SqlValue[]): unknown;
  step(): boolean;
  reset(): void;
  get(params: []): unknown;
  finalize?(): void;
}

export interface WasmDbLike {
  exec(sql: string): unknown;
  exec(opts: {
    sql: string;
    bind?: SqlValue[];
    rowMode?: 'object' | 'array';
    returnValue?: 'resultRows';
  }): unknown;
  changes(): number;
  prepare?(sql: string): WasmStmtLike;
  close(): void;
}

export interface WasmSqlite3Like {
  oo1: {
    DB: new (filename: string, flags?: string) => WasmDbLike;
  };
}

const STMT_CACHE_LIMIT = 64;
const DDL_SQL_RE = /^\s*(?:CREATE|DROP|ALTER|REINDEX|VACUUM)\b/i;

function rethrow(err: unknown): never {
  if (isStorageFullError(err)) throw new StorageFullError();
  throw err;
}

export function createWasmExecutor(db: WasmDbLike): SqlExecutor {
  // 预编译语句缓存：反复执行的 SQL（批量导入、单卡写入、搜索）省去每次解析/编译开销
  const stmtCache = new Map<string, WasmStmtLike>();
  const busy = new Set<string>();

  function dropStmt(sql: string): void {
    const stmt = stmtCache.get(sql);
    if (!stmt) return;
    stmtCache.delete(sql);
    try {
      stmt.finalize?.();
    } catch {
      /* 语句可能已被 SQLite 释放 */
    }
  }

  function clearStmts(): void {
    for (const sql of [...stmtCache.keys()]) dropStmt(sql);
  }

  function acquireStmt(sql: string): WasmStmtLike | null {
    if (!db.prepare || busy.has(sql)) return null;
    const cached = stmtCache.get(sql);
    if (cached) return cached;
    const stmt = db.prepare(sql);
    if (stmtCache.size >= STMT_CACHE_LIMIT) {
      const oldest = stmtCache.keys().next().value;
      if (oldest !== undefined) dropStmt(oldest);
    }
    stmtCache.set(sql, stmt);
    return stmt;
  }

  return {
    exec(sql: string): void {
      try {
        if (DDL_SQL_RE.test(sql)) clearStmts();
        db.exec(sql);
      } catch (err) {
        rethrow(err);
      }
    },
    all<T>(sql: string, params: SqlValue[] = []): T[] {
      try {
        const rows = db.exec({ sql, bind: params, rowMode: 'object', returnValue: 'resultRows' }) as Array<Record<string, unknown>>;
        return rows.map((r) => ({ ...r })) as T[];
      } catch (err) {
        rethrow(err);
      }
    },
    allArrays<T extends SqlValue[] = SqlValue[]>(sql: string, params: SqlValue[] = []): T[] {
      let stmt: WasmStmtLike | null = null;
      try {
        stmt = acquireStmt(sql);
      } catch (err) {
        rethrow(err);
      }
      if (!stmt) {
        try {
          return db.exec({ sql, bind: params, rowMode: 'array', returnValue: 'resultRows' }) as T[];
        } catch (err) {
          rethrow(err);
        }
      }
      busy.add(sql);
      let failed = false;
      try {
        if (params.length > 0) stmt.bind(params);
        const rows: SqlValue[][] = [];
        while (stmt.step()) rows.push(stmt.get([]) as SqlValue[]);
        return rows as T[];
      } catch (err) {
        failed = true;
        dropStmt(sql);
        rethrow(err);
      } finally {
        busy.delete(sql);
        if (!failed) {
          try {
            stmt.reset();
          } catch {
            dropStmt(sql);
          }
        }
      }
    },
    run(sql: string, params: SqlValue[] = []): number {
      let stmt: WasmStmtLike | null = null;
      try {
        stmt = acquireStmt(sql);
      } catch (err) {
        rethrow(err);
      }
      if (!stmt) {
        try {
          db.exec({ sql, bind: params });
          return db.changes();
        } catch (err) {
          rethrow(err);
        }
      }
      busy.add(sql);
      let failed = false;
      try {
        if (params.length > 0) stmt.bind(params);
        stmt.step();
        return db.changes();
      } catch (err) {
        failed = true;
        dropStmt(sql);
        rethrow(err);
      } finally {
        busy.delete(sql);
        if (!failed) {
          try {
            stmt.reset();
          } catch {
            dropStmt(sql);
          }
        }
      }
    },
    close(): void {
      clearStmts();
      db.close();
    },
  };
}

/** 用已经初始化好的 sqlite3 模块打开一个数据库（filename 可为 `:memory:` 或 sahpool 下的路径） */
export function openWasmDb(sqlite3: WasmSqlite3Like, filename = ':memory:'): SqlExecutor {
  const db = new sqlite3.oo1.DB(filename);
  return createWasmExecutor(db);
}
