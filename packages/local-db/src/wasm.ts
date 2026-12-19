/** Node 测试与工具用入口：静态加载 sqlite-wasm（浏览器端从静态资源动态加载，不经过这里）。 */
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import type { SqlExecutor } from './types.ts';
import { openWasmDb, type WasmSqlite3Like } from './wasm-executor.ts';

export async function openSqliteWasm(filename = ':memory:'): Promise<SqlExecutor> {
  const sqlite3 = await sqlite3InitModule();
  return openWasmDb(sqlite3 as unknown as WasmSqlite3Like, filename);
}
