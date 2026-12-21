/** 附件本地 Blob 与按 SHA-256 命名的缩略图/原图缓存（IndexedDB，LRU 上限 2GB） */
const DB_NAME = 'note-attachments';
const DB_VERSION = 1;
const LOCAL_STORE = 'local';
const CACHE_STORE = 'cache';
export const IMAGE_CACHE_LIMIT_BYTES = 2 * 1024 * 1024 * 1024;

interface CacheRow {
  sha: string;
  bytes: number;
  lastUsed: number;
  blob: Blob;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LOCAL_STORE)) db.createObjectStore(LOCAL_STORE);
        if (!db.objectStoreNames.contains(CACHE_STORE)) db.createObjectStore(CACHE_STORE, { keyPath: 'sha' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function putLocalBlob(id: string, kind: 'orig' | 'thumb', blob: Blob): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const tx = db.transaction(LOCAL_STORE, 'readwrite');
  tx.objectStore(LOCAL_STORE).put(blob, `${id}:${kind}`);
  await txDone(tx);
}

export async function getLocalBlob(id: string, kind: 'orig' | 'thumb'): Promise<Blob | null> {
  const db = await openDb();
  if (!db) return null;
  const tx = db.transaction(LOCAL_STORE, 'readonly');
  const res = await reqToPromise(tx.objectStore(LOCAL_STORE).get(`${id}:${kind}`));
  return res instanceof Blob ? res : null;
}

export async function getCachedBlob(sha: string): Promise<Blob | null> {
  const db = await openDb();
  if (!db) return null;
  const tx = db.transaction(CACHE_STORE, 'readwrite');
  const store = tx.objectStore(CACHE_STORE);
  const row = (await reqToPromise(store.get(sha))) as CacheRow | undefined;
  if (!row) {
    await txDone(tx);
    return null;
  }
  row.lastUsed = Date.now();
  store.put(row);
  await txDone(tx);
  return row.blob;
}

/** 写入缓存并按 lastUsed 淘汰最旧条目，保持总量 ≤ 2GB */
export async function putCachedBlob(sha: string, blob: Blob): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const tx = db.transaction(CACHE_STORE, 'readwrite');
  const store = tx.objectStore(CACHE_STORE);
  store.put({ sha, bytes: blob.size, lastUsed: Date.now(), blob } satisfies CacheRow);
  const all = (await reqToPromise(store.getAll())) as CacheRow[];
  let total = all.reduce((sum, r) => sum + r.bytes, 0);
  if (total > IMAGE_CACHE_LIMIT_BYTES) {
    const sorted = all.filter((r) => r.sha !== sha).sort((a, b) => a.lastUsed - b.lastUsed);
    for (const row of sorted) {
      if (total <= IMAGE_CACHE_LIMIT_BYTES) break;
      store.delete(row.sha);
      total -= row.bytes;
    }
  }
  await txDone(tx);
}

export async function clearAttachmentCache(): Promise<number> {
  const db = await openDb();
  if (!db) return 0;
  const tx = db.transaction(CACHE_STORE, 'readwrite');
  const store = tx.objectStore(CACHE_STORE);
  const count = await reqToPromise(store.count());
  store.clear();
  await txDone(tx);
  return count;
}

export async function attachmentCacheCount(): Promise<number> {
  const db = await openDb();
  if (!db) return 0;
  const tx = db.transaction(CACHE_STORE, 'readonly');
  const count = await reqToPromise(tx.objectStore(CACHE_STORE).count());
  await txDone(tx);
  return count;
}

export interface AttachmentCacheStats {
  count: number;
  bytes: number;
}

/** 图片缓存条目数与总字节数（设置 · 缓存页展示占用用） */
export async function attachmentCacheStats(): Promise<AttachmentCacheStats> {
  const db = await openDb();
  if (!db) return { count: 0, bytes: 0 };
  const tx = db.transaction(CACHE_STORE, 'readonly');
  const rows = (await reqToPromise(tx.objectStore(CACHE_STORE).getAll())) as CacheRow[];
  await txDone(tx);
  return { count: rows.length, bytes: rows.reduce((sum, row) => sum + (row.bytes || 0), 0) };
}
