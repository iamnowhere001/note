/**
 * SQLite 专用 Worker：持有 OPFS sahpool 数据库（v3.0 §5.5）。
 * sqlite-wasm 从静态资源 /sqlite-wasm/index.mjs 动态加载，不进入首屏 bundle。
 */
import {
  LocalDb,
  createWasmExecutor,
  isStorageFullError,
  migrateFromLocalStorageRaw,
  type WasmDbLike,
  type WasmSqlite3Like,
} from '@note/local-db';
import { importLocalSnapshot } from '@note/local-db';
import type { StoreOp, StoreOpOutcome, SnapshotData, WorkerRequest, WorkerResponse } from './sqlite-protocol.ts';

interface PoolLike {
  OpfsSAHPoolDb: new (filename: string) => WasmDbLike;
  addCapacity(entries: number): Promise<number>;
  getCapacity(): number;
  pauseVfs?(): unknown;
}

interface Sqlite3Like extends WasmSqlite3Like {
  installOpfsSAHPoolVfs(opts: { name?: string; directory?: string; initialCapacity?: number }): Promise<PoolLike>;
}

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(msg: WorkerResponse): void;
};

let db: LocalDb | null = null;
let pool: PoolLike | null = null;

function snapshotOf(local: LocalDb): SnapshotData {
  const notes: SnapshotData['notes'] = {};
  for (const n of local.listNotes()) notes[n.id] = n;
  const pending: SnapshotData['pending'] = {};
  for (const p of local.listPending()) pending[p.noteId] = p;
  const kbs: NonNullable<SnapshotData['kbs']> = {};
  for (const kb of local.listKbs()) kbs[kb.id] = kb;
  const docs: NonNullable<SnapshotData['docs']> = {};
  for (const doc of local.listDocs()) docs[doc.id] = doc;
  const docPending: NonNullable<SnapshotData['docPending']> = {};
  for (const p of local.listDocPending()) docPending[p.entityId] = p;
  return {
    notes,
    pending,
    setting: local.getSetting(),
    meta: local.getMeta(),
    kbs,
    docs,
    docPending,
    localMeta: local.listLocalMeta(),
  };
}

function applyOp(local: LocalDb, op: StoreOp): number | undefined {
  switch (op.type) {
    case 'putNote':
      local.putNote(op.note);
      return undefined;
    case 'deleteNote':
      local.deleteNote(op.id);
      return undefined;
    case 'putPending':
      local.putPending(op.pending);
      return undefined;
    case 'deletePending':
      local.deletePending(op.noteId);
      return undefined;
    case 'putSetting':
      local.putSetting(op.setting);
      return undefined;
    case 'putMeta':
      local.putMeta(op.meta);
      return undefined;
    case 'clearAll':
      local.clearAll();
      return undefined;
    case 'clearImageCache':
      return local.clearImageCache();
    case 'importSnapshot':
      importLocalSnapshot(local, op.snapshot);
      return undefined;
    case 'putHistory':
      local.recordHistory(op.noteId, op.content, op.savedAt);
      return undefined;
    case 'putKb':
      local.putKb(op.kb);
      return undefined;
    case 'deleteKb':
      local.deleteKb(op.id);
      return undefined;
    case 'putDoc':
      local.putDoc(op.doc);
      return undefined;
    case 'deleteDoc':
      local.deleteDoc(op.id);
      return undefined;
    case 'putDocPending':
      local.putDocPending(op.pending);
      return undefined;
    case 'deleteDocPending':
      local.deleteDocPending(op.entityId);
      return undefined;
    case 'putLocalMeta':
      local.putLocalMeta(op.key, op.value);
      return undefined;
    case 'putDocHistory':
      local.recordDocHistory(op.docId, op.title, op.content, op.savedAt, op.forceNew === true ? { forceNew: true } : undefined);
      return undefined;
    case 'renameDocHistory':
      local.renameDocHistory(op.id, op.name);
      return undefined;
    case 'deleteDocHistory':
      local.deleteDocHistory(op.id);
      return undefined;
    case 'resetDocsData':
      local.resetDocsData();
      return undefined;
  }
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/** 批量写入共享一次外层提交，逐条失败仍只影响自身并保留各自错误结果 */
function applyBatch(local: LocalDb, ops: StoreOp[]): StoreOpOutcome[] {
  return local.runBatch(ops.map((op) => () => applyOp(local, op))).map((result): StoreOpOutcome => {
    if (result.ok) return result.value === undefined ? { ok: true } : { ok: true, cleared: result.value };
    return {
      ok: false,
      storageFull: isStorageFullError(result.error),
      message: errorMessage(result.error, '本地库操作失败'),
    };
  });
}

async function initDb(capacityEntries: number): Promise<void> {
  const url = new URL('/sqlite-wasm/index.mjs', self.location.origin).href;
  const mod = (await import(/* @vite-ignore */ url)) as { default: () => Promise<Sqlite3Like> };
  const sqlite3 = await mod.default();
  pool = await sqlite3.installOpfsSAHPoolVfs({ name: 'opfs-sahpool', directory: 'note-sahpool', initialCapacity: capacityEntries });
  const exec = createWasmExecutor(new pool.OpfsSAHPoolDb('/note.sqlite3'));
  db = new LocalDb(exec);
}

ctx.onmessage = (ev) => {
  const req = ev.data;
  try {
    if (req.type === 'init') {
      void (async () => {
        try {
          await initDb(req.capacityEntries);
          const local = db as LocalDb;
          const migrated = req.legacyRaw ? migrateFromLocalStorageRaw(req.legacyRaw, local).migrated : false;
          ctx.postMessage({ id: req.id, ok: true, snapshot: snapshotOf(local), migrated, capacity: pool?.getCapacity() ?? 0 });
        } catch (err) {
          const storageFull = isStorageFullError(err);
          ctx.postMessage({ id: req.id, ok: false, storageFull, message: err instanceof Error ? err.message : '本地库初始化失败' });
        }
      })();
      return;
    }
    const local = db;
    if (!local) throw new Error('本地库尚未初始化');
    if (req.type === 'op') {
      const cleared = applyOp(local, req.op);
      ctx.postMessage({ id: req.id, ok: true, cleared });
    } else if (req.type === 'batch') {
      ctx.postMessage({ id: req.id, ok: true, results: applyBatch(local, req.ops) });
    } else if (req.type === 'search') {
      ctx.postMessage({ id: req.id, ok: true, hits: local.searchNotes(req.query) });
    } else if (req.type === 'searchDocs') {
      ctx.postMessage({ id: req.id, ok: true, docHits: local.searchDocs(req.query) });
    } else if (req.type === 'history') {
      ctx.postMessage({ id: req.id, ok: true, history: db?.listHistoryEntries(req.noteId) ?? [] });
    } else if (req.type === 'docHistory') {
      ctx.postMessage({ id: req.id, ok: true, docHistory: local.listDocHistory(req.docId) });
    } else if (req.type === 'addCapacity') {
      void (async () => {
        try {
          const capacity = pool ? await pool.addCapacity(req.entries) : 0;
          ctx.postMessage({ id: req.id, ok: true, capacity });
        } catch (err) {
          ctx.postMessage({
            id: req.id,
            ok: false,
            storageFull: isStorageFullError(err),
            message: err instanceof Error ? err.message : '扩容失败',
          });
        }
      })();
    } else if (req.type === 'close') {
      local.close();
      pool?.pauseVfs?.();
      ctx.postMessage({ id: req.id, ok: true });
    }
  } catch (err) {
    ctx.postMessage({
      id: req.id,
      ok: false,
      storageFull: isStorageFullError(err),
      message: err instanceof Error ? err.message : '本地库操作失败',
    });
  }
};
