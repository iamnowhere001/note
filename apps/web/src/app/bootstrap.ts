/**
 * Web 本地库启动（v3.0 §5.5）：
 * - 专用 Worker 持有 sqlite-wasm + OPFS sahpool 数据库；
 * - Web Locks 选唯一主标签页，其他标签等待接管；主标签关闭后等待的标签重开同一 sahpool；
 * - 首次打开时把 localStorage 旧数据一次性导入 SQLite 并保留备份；
 * - 不支持时明确回退到 localStorage（界面显示提示）。
 * 说明：sahpool 的 initialCapacity 是「文件槽位数」而不是字节数；字节配额由浏览器 storage quota 决定。
 */
import { DesktopNoteStore } from '../store/store-desktop.ts';
import { SqliteNoteStore } from '../store/store-sqlite.ts';
import { isTauri, tauriInvoke } from './tauri.ts';
import { normalizeOrigin, readDesktopToken, readSavedServer } from '../api/desktopToken.ts';
import { mergeLocalIntoRemote } from './desktopMerge.ts';
import type { SnapshotData } from '../store/sqlite-protocol.ts';
import type { WebNoteStore } from '../store/web-store.ts';
import { SqliteWorkerClient } from '../store/worker-client.ts';
import type { MirrorNoteStore } from '../store/mirror-store.ts';

export type BootPhase = 'opening' | 'waiting' | 'migrating' | 'ready' | 'fallback';

export interface BootMeta {
  waited: boolean;
  attempts: number;
  durationMs: number;
  capacityEntries: number;
  capacity: number;
}

export interface BootResult {
  store: WebNoteStore;
  phase: BootPhase;
  reason?: string;
  meta: BootMeta;
}

const LOCK_NAME = 'note.local-db';
const LS_KEY = 'note.local.v1';
const LS_BACKUP_KEY = 'note.local.v1.backup';

/** 根据 storage.estimate 的剩余配额决定 sahpool 文件槽位数（4–8 个；配额越充裕留越多临时文件槽） */
export function initialPoolEntries(estimate: { quota?: number; usage?: number } | null | undefined): number {
  const quota = estimate?.quota ?? 0;
  const free = quota - (estimate?.usage ?? 0);
  if (free >= 512 * 1024 * 1024) return 8;
  if (free >= 64 * 1024 * 1024) return 6;
  return 4;
}

export function supportsOpfsSahpool(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const storage = navigator.storage as StorageManager | undefined;
  return (
    typeof Worker === 'function' &&
    typeof storage?.getDirectory === 'function' &&
    typeof navigator.locks?.request === 'function'
  );
}

async function isPrimaryLockHeld(name = LOCK_NAME): Promise<boolean> {
  try {
    const state = await navigator.locks.query();
    return [...(state.held ?? []), ...(state.pending ?? [])].some((l) => l.name === name);
  } catch {
    return false;
  }
}

/** 主标签页锁端口的最小结构；便于单测注入内存锁管理器，不必启动真实浏览器。 */
export interface PrimaryLockPort {
  request(
    name: string,
    options: { mode: 'exclusive'; ifAvailable?: boolean },
    callback: (lock: object | null) => Promise<unknown> | unknown,
  ): Promise<unknown>;
}

interface PrimaryLock {
  acquired: Promise<void>;
  release: () => void;
}

/**
 * 先无阻塞试锁（ifAvailable）：锁被占用时立刻回调 onWaiting 再排队等释放。
 * 两个标签页同时打开时 query 还看不到锁，靠这里把后到者从「正在打开」切到「等待接管」。
 */
export function requestPrimaryLock(
  onWaiting?: () => void,
  locks: PrimaryLockPort = navigator.locks,
  name = LOCK_NAME,
): PrimaryLock {
  let resolveAcquired!: () => void;
  let release!: () => void;
  const acquired = new Promise<void>((r) => {
    resolveAcquired = r;
  });
  const held = new Promise<void>((r) => {
    release = r;
  });
  const hold = async (): Promise<void> => {
    resolveAcquired();
    await held;
  };
  void locks
    .request(name, { mode: 'exclusive', ifAvailable: true }, async (lock) => {
      if (lock) return hold();
      onWaiting?.();
      await locks.request(name, { mode: 'exclusive' }, hold);
    })
    .catch(() => undefined);
  return { acquired, release: () => release() };
}

function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function backupAndRemoveLocalStorage(raw: string): void {
  try {
    localStorage.setItem(LS_BACKUP_KEY, raw);
    localStorage.removeItem(LS_KEY);
  } catch {
    // 备份写不下时保留原 key，不丢旧数据
  }
}

async function fallbackStore(reason: string, meta: BootMeta): Promise<BootResult> {
  const { LocalStorageNoteStore } = await import('../store/store.ts');
  return { store: new LocalStorageNoteStore(), phase: 'fallback', reason, meta };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

/** 桌面端本次启动应打开的库：已保存服务器且持有该服务器 token → 对应 origin 库；否则 local 本地模式 */
export function desktopBootOrigin(): string {
  const server = readSavedServer();
  return server && readDesktopToken(server) ? normalizeOrigin(server) : 'local';
}

/** 桌面端（Tauri）：Rust actor 持有 rusqlite，按 origin 分库；本地模式不发任何网络请求 */
async function attachDocs<T extends MirrorNoteStore>(store: T): Promise<T> {
  const { attachMirrorDocs } = await import('../store/mirror-docs.ts');
  attachMirrorDocs(store);
  return store;
}

async function bootDesktopStore(onPhase?: (p: BootPhase) => void): Promise<BootResult> {
  const started = Date.now();
  const meta: BootMeta = { waited: false, attempts: 1, durationMs: 0, capacityEntries: 0, capacity: 0 };
  onPhase?.('opening');
  const origin = desktopBootOrigin();
  try {
    const snapshot = await tauriInvoke<SnapshotData>('db_init', { origin });
    const store = await attachDocs(new DesktopNoteStore(snapshot, origin));
    meta.durationMs = Date.now() - started;
    onPhase?.('ready');
    return { store, phase: 'ready', meta };
  } catch (err) {
    meta.durationMs = Date.now() - started;
    onPhase?.('fallback');
    const reason = err instanceof Error ? err.message : '桌面本地库初始化失败';
    return fallbackStore(reason, meta);
  }
}

/**
 * 切换桌面端本地库（连接服务器 / 断开回本地模式）。
 * mergeFrom 仅在从 local 库首次带入笔记时传入：把源库独有笔记并入目标库后再交给调用方切换界面。
 */
export async function switchDesktopStore(
  origin: string,
  mergeFrom?: DesktopNoteStore | null,
): Promise<{ store: DesktopNoteStore; merged: number }> {
  const snapshot = await tauriInvoke<SnapshotData>('db_init', { origin });
  const store = await attachDocs(new DesktopNoteStore(snapshot, origin));
  let merged = 0;
  if (mergeFrom && mergeFrom.origin !== origin) {
    const source = mergeFrom.exportSnapshot();
    const res = mergeLocalIntoRemote(snapshot, {
      notes: source.notes,
      pending: source.pending,
      setting: source.setting,
      meta: source.meta,
    });
    merged = res.addedNotes;
    if (merged > 0 || res.addedSetting) store.importSnapshot({ v: 1, ...res.snapshot });
  }
  return { store, merged };
}

/** 启动本地库；失败时回退 localStorage（reason 用于界面提示，不静默） */
export async function bootWebStore(onPhase?: (p: BootPhase) => void): Promise<BootResult> {
  const started = Date.now();
  // 按是否有本地 IPC 桥选择：真机 Android 壳（Tauri）与桌面壳走 Rust 本地库；浏览器（含 Android 浏览器）走 OPFS SQLite
  if (isTauri()) return bootDesktopStore(onPhase);
  const meta: BootMeta = { waited: false, attempts: 0, durationMs: 0, capacityEntries: 0, capacity: 0 };
  if (!supportsOpfsSahpool()) {
    meta.durationMs = Date.now() - started;
    onPhase?.('fallback');
    return fallbackStore('浏览器不支持 OPFS 持久化', meta);
  }

  const waited = await isPrimaryLockHeld();
  meta.waited = waited;
  onPhase?.(waited ? 'waiting' : 'opening');
  const lock = requestPrimaryLock(() => {
    // 同时打开时预查看不到锁：实际排队就补切等待文案
    meta.waited = true;
    onPhase?.('waiting');
  });
  await lock.acquired;

  const estimate = await navigator.storage.estimate().catch(() => undefined);
  const capacityEntries = initialPoolEntries(estimate);
  meta.capacityEntries = capacityEntries;
  const legacyRaw = safeGetItem(LS_KEY);
  if (legacyRaw) onPhase?.('migrating');

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    meta.attempts = attempt + 1;
    const client = new SqliteWorkerClient();
    try {
      const res = await client.init(capacityEntries, legacyRaw);
      if (res.migrated && legacyRaw) backupAndRemoveLocalStorage(legacyRaw);
      const store = await attachDocs(new SqliteNoteStore(client, res.snapshot));
      meta.capacity = res.capacity;
      meta.durationMs = Date.now() - started;
      window.addEventListener('pagehide', (ev) => {
        if (ev.persisted) return;
        store.close();
        lock.release();
      });
      onPhase?.('ready');
      return { store, phase: 'ready', meta };
    } catch (err) {
      lastError = err;
      client.close();
      if (attempt < 2) await sleep(150 * (attempt + 1));
    }
  }
  lock.release();
  meta.durationMs = Date.now() - started;
  onPhase?.('fallback');
  const reason = lastError instanceof Error ? lastError.message : '本地库初始化失败';
  return fallbackStore(reason, meta);
}
