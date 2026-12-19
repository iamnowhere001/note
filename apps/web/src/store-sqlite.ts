/**
 * Web 主路径本地库：主线程内存镜像（同步 NoteStore，供 UI/同步引擎无等待读写）
 * + SQLite Worker 的 OPFS sahpool 持久化（每次写入立即发往 Worker，搜索走 Worker 的 FTS）。
 */
import { DEFAULT_META, InMemoryStore } from '@note/sync';
import type { LocalNote, LocalSetting, PendingMutation, SyncMeta } from '@note/sync';
import type { SnapshotData, StoreOp } from './sqlite-protocol.ts';
import { parseBackupJson, serializeSnapshot, type StoreSnapshot } from './snapshot.ts';
import type { SearchResult, WebNoteStore } from './web-store.ts';
import type { SqliteWorkerClient } from './worker-client.ts';

function toSnapshotData(snapshot: StoreSnapshot): SnapshotData {
  return { notes: snapshot.notes, pending: snapshot.pending, setting: snapshot.setting, meta: snapshot.meta };
}

export class SqliteNoteStore implements WebNoteStore {
  readonly kind = 'sqlite' as const;
  private readonly mem = new InMemoryStore();
  private readonly client: SqliteWorkerClient;
  private readonly storageListeners = new Set<(full: boolean) => void>();
  private full = false;

  constructor(client: SqliteWorkerClient, snapshot: SnapshotData) {
    this.client = client;
    this.load(snapshot);
    client.onStorageEvent = (full) => this.setFull(full);
  }

  private load(snapshot: SnapshotData): void {
    this.mem.notes.clear();
    this.mem.pending.clear();
    for (const n of Object.values(snapshot.notes)) this.mem.notes.set(n.id, structuredClone(n));
    for (const p of Object.values(snapshot.pending)) this.mem.pending.set(p.noteId, structuredClone(p));
    this.mem.setting = snapshot.setting ? structuredClone(snapshot.setting) : null;
    this.mem.meta = { ...snapshot.meta };
  }

  private emit(op: StoreOp): void {
    this.client.sendOp(op);
  }

  private setFull(full: boolean): void {
    if (this.full === full) return;
    this.full = full;
    for (const cb of this.storageListeners) cb(full);
  }

  subscribeStorage(listener: (full: boolean) => void): () => void {
    this.storageListeners.add(listener);
    return () => this.storageListeners.delete(listener);
  }

  getNote(id: string): LocalNote | null {
    return this.mem.getNote(id);
  }
  listNotes(): LocalNote[] {
    return this.mem.listNotes();
  }
  putNote(note: LocalNote): void {
    this.mem.putNote(note);
    this.emit({ type: 'putNote', note });
  }
  deleteNote(id: string): void {
    this.mem.deleteNote(id);
    this.emit({ type: 'deleteNote', id });
  }
  listDirtyNotes(): LocalNote[] {
    return this.mem.listDirtyNotes();
  }
  getPending(noteId: string): PendingMutation | null {
    return this.mem.getPending(noteId);
  }
  putPending(p: PendingMutation): void {
    this.mem.putPending(p);
    this.emit({ type: 'putPending', pending: p });
  }
  deletePending(noteId: string): void {
    this.mem.deletePending(noteId);
    this.emit({ type: 'deletePending', noteId });
  }
  listPending(): PendingMutation[] {
    return this.mem.listPending();
  }
  getSetting(): LocalSetting | null {
    return this.mem.getSetting();
  }
  putSetting(s: LocalSetting): void {
    this.mem.putSetting(s);
    this.emit({ type: 'putSetting', setting: s });
  }
  getMeta(): SyncMeta {
    return this.mem.getMeta();
  }
  putMeta(meta: SyncMeta): void {
    this.mem.putMeta(meta);
    this.emit({ type: 'putMeta', meta });
  }

  searchNotes(query: string): Promise<SearchResult[]> {
    return this.client.search(query);
  }

  exportSnapshot(): StoreSnapshot {
    const notes: Record<string, LocalNote> = {};
    for (const n of this.mem.listNotes()) notes[n.id] = n;
    const pending: Record<string, PendingMutation> = {};
    for (const p of this.mem.listPending()) pending[p.noteId] = p;
    return { v: 1, notes, pending, setting: this.mem.getSetting(), meta: this.mem.getMeta() };
  }

  importSnapshot(snapshot: StoreSnapshot): { notes: number } {
    const data = toSnapshotData(snapshot);
    this.load(data);
    this.emit({ type: 'importSnapshot', snapshot: data });
    return { notes: Object.keys(data.notes).length };
  }

  exportAll(): string {
    return serializeSnapshot(this.exportSnapshot(), new Date().toISOString());
  }

  importAll(json: string): { notes: number } {
    return this.importSnapshot(parseBackupJson(json));
  }

  clearAll(): void {
    this.load({ notes: {}, pending: {}, setting: null, meta: { ...DEFAULT_META } });
    this.emit({ type: 'clearAll' });
  }

  clearImageCache(): number {
    this.emit({ type: 'clearImageCache' });
    return 0;
  }

  addCapacity(entries: number): Promise<number> {
    return this.client.addCapacity(entries);
  }

  close(): void {
    this.client.close();
  }
}
