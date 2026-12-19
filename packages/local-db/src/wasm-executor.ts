/** sqlite-wasm 的 oo1 DB → SqlExecutor（不静态依赖 sqlite-wasm，便于 Web 端按需加载）。 */
import { StorageFullError, isStorageFullError, type SqlExecutor, type SqlValue } from './types.ts';

export interface WasmDbLike {
  exec(sql: string): unknown;
  exec(opts: {
    sql: string;
    bind?: SqlValue[];
    rowMode?: 'object';
    returnValue?: 'resultRows';
  }): unknown;
  changes(): number;
  close(): void;
}

export interface WasmSqlite3Like {
  oo1: {
    DB: new (filename: string, flags?: string) => WasmDbLike;
  };
}

function rethrow(err: unknown): never {
  if (isStorageFullError(err)) throw new StorageFullError();
  throw err;
}

export function createWasmExecutor(db: WasmDbLike): SqlExecutor {
  return {
    exec(sql: string): void {
      try {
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
    run(sql: string, params: SqlValue[] = []): number {
      try {
        db.exec({ sql, bind: params });
        return db.changes();
      } catch (err) {
        rethrow(err);
      }
    },
    close(): void {
      db.close();
    },
  };
}

/** 用已经初始化好的 sqlite3 模块打开一个数据库（filename 可为 `:memory:` 或 sahpool 下的路径） */
export function openWasmDb(sqlite3: WasmSqlite3Like, filename = ':memory:'): SqlExecutor {
  const db = new sqlite3.oo1.DB(filename);
  return createWasmExecutor(db);
}
