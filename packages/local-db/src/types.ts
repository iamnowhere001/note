/** 本地 SQL 执行器端口：sqlite-wasm（Web）与测试适配器共用；LocalDb 只依赖这个最小接口。 */

export type SqlValue = string | number | null;

export interface SqlExecutor {
  exec(sql: string): void;
  all<T>(sql: string, params?: SqlValue[]): T[];
  /** 可选：按列数组返回结果行（sqlite-wasm 数组模式比对象模式少建键名，批量读取更快；缺省回退 all） */
  allArrays?<T extends SqlValue[] = SqlValue[]>(sql: string, params?: SqlValue[]): T[];
  run(sql: string, params?: SqlValue[]): number;
  close?(): void;
}

export class StorageFullError extends Error {
  constructor(message = '本地存储空间不足') {
    super(message);
    this.name = 'StorageFullError';
  }
}

/** 识别 SQLITE_FULL（结果码 13）与浏览器 QuotaExceededError */
export function isStorageFullError(err: unknown): boolean {
  if (err instanceof StorageFullError) return true;
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; message?: unknown; resultCode?: unknown };
  if (e.resultCode === 13) return true;
  const name = typeof e.name === 'string' ? e.name : '';
  const message = typeof e.message === 'string' ? e.message : '';
  if (name === 'QuotaExceededError' || name === 'StorageFullError') return true;
  return /SQLITE_FULL|QuotaExceeded|database or disk is full|quota/i.test(message);
}
