/**
 * 以笔记快照数组引用为键的派生计算缓存（M95-02）。
 * 笔记列表是不可变快照（内容变化会换新数组）：同一份快照重复进入视图直接命中，旧快照可被回收。
 * 只缓存纯计算结果，不缓存函数或可变 DOM；同一快照键过多时按插入顺序淘汰最旧项。
 */
const STORES = new WeakMap<readonly object[], Map<string, unknown>>();
const MAX_KEYS = 24;

export function memoByNotes<A extends readonly object[], R>(notes: A, key: string, compute: () => R): R {
  let bucket = STORES.get(notes);
  if (!bucket) {
    bucket = new Map<string, unknown>();
    STORES.set(notes, bucket);
  }
  if (bucket.has(key)) return bucket.get(key) as R;
  const value = compute();
  if (bucket.size >= MAX_KEYS) {
    const oldest = bucket.keys().next().value;
    if (oldest !== undefined) bucket.delete(oldest);
  }
  bucket.set(key, value);
  return value;
}

/** 测试辅助：丢弃某个快照的缓存（生产代码无需调用） */
export function clearMemoFor(notes: readonly object[]): void {
  STORES.delete(notes);
}