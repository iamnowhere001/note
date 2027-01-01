/**
 * 内存镜像本地库：主线程同步 NoteStore（供 UI/同步引擎无等待读写）+ 异步持久化传输。
 * Web 用 SQLite Worker（store-sqlite.ts），桌面端用 Tauri 命令（store-desktop.ts）。
 */
import { searchDocsInMemory } from '@note/core';
import { cloneNote, clonePending, DEFAULT_META, InMemoryStore } from '@note/sync';
import type {
  DocHistoryEntry,
  DocPendingMutation,
  LocalDoc,
  LocalKb,
  LocalNote,
  LocalSetting,
  NoteHistoryEntry,
  PendingMutation,
  SyncMeta,
} from '@note/sync';
import type { SnapshotData, StoreOp } from './sqlite-protocol.ts';
import { parseBackupJson, serializeSnapshot, type StoreSnapshot } from '../domain/transfer/snapshot.ts';
import type { DocSearchHit, SearchResult, WebNoteStore } from './web-store.ts';

export interface MirrorTransport {
  sendOp(op: StoreOp): void;
  search(query: string): Promise<SearchResult[]>;
  searchDocs?(query: string): Promise<DocSearchHit[]>;
  listHistory(noteId: string): Promise<NoteHistoryEntry[]>;
  docHistory?(docId: string): Promise<DocHistoryEntry[]>;
}

function toSnapshotData(snapshot: StoreSnapshot): SnapshotData {
  return { notes: snapshot.notes, pending: snapshot.pending, setting: snapshot.setting, meta: snapshot.meta };
}

export abstract class MirrorNoteStore implements WebNoteStore {
  abstract readonly kind: WebNoteStore['kind'];
  declare docRevision: () => number;
  declare getKb: (id: string) => LocalKb | null;
  declare listKbs: () => LocalKb[];
  declare putKb: (kb: LocalKb) => void;
  declare deleteKb: (id: string) => void;
  declare listDirtyKbs: () => LocalKb[];
  declare getDoc: (id: string) => LocalDoc | null;
  declare listDocs: () => LocalDoc[];
  declare putDoc: (doc: LocalDoc) => void;
  declare deleteDoc: (id: string) => void;
  declare listDirtyDocs: () => LocalDoc[];
  declare getDocPending: (entityId: string) => DocPendingMutation | null;
  declare putDocPending: (pending: DocPendingMutation) => void;
  declare deleteDocPending: (entityId: string) => void;
  declare listDocPending: () => DocPendingMutation[];
  declare getLocalMeta: (key: string) => string | null;
  declare putLocalMeta: (key: string, value: string) => void;
  declare recordDocHistory: (
    docId: string,
    title: string,
    content: string,
    savedAt: number,
    opts?: { forceNew?: boolean },
  ) => void;
  declare listDocHistory: (docId: string) => DocHistoryEntry[];
  declare fetchDocHistory: (docId: string) => Promise<DocHistoryEntry[]>;
  declare renameDocHistory: (id: number, name: string | null) => void;
  declare deleteDocHistory: (id: number) => void;
  declare resetDocsData: () => void;
  readonly mem = new InMemoryStore();
  private readonly storageListeners = new Set<(full: boolean) => void>();
  /** 只读快照缓存：未改动的笔记复用同一对象，写操作按需失效 */
  private readonly readonlyCache = new Map<string, LocalNote>();
  transport: MirrorTransport | null = null;
  private full = false;
  private noteRev = 0;
  /** 刚记录、尚未从持久层读回的旧版本（负数临时 id）；打开历史面板时与查询结果合并 */
  private readonly recentHistory = new Map<string, NoteHistoryEntry[]>();
  private historySeq = 1;
  /** 文档域首屏快照，由 mirror-docs 懒模块挂载时装载；只保留文档域字段，不再滞留整份笔记快照（M186-01 省内存） */
  readonly docSnapshot: Pick<SnapshotData, 'kbs' | 'docs' | 'docPending' | 'localMeta'>;
  clearDocs: (() => void) | null = null;

  constructor(snapshot: SnapshotData) {
    this.docSnapshot = {
      kbs: snapshot.kbs,
      docs: snapshot.docs,
      docPending: snapshot.docPending,
      localMeta: snapshot.localMeta,
    };
    this.load(snapshot);
  }

  protected setTransport(transport: MirrorTransport): void {
    this.transport = transport;
  }

  protected setFull(full: boolean): void {
    if (this.full === full) return;
    this.full = full;
    for (const cb of this.storageListeners) cb(full);
  }

  private load(snapshot: SnapshotData): void {
    this.noteRev += 1;
    this.readonlyCache.clear();
    this.mem.notes.clear();
    this.mem.pending.clear();
    for (const n of Object.values(snapshot.notes)) this.mem.notes.set(n.id, cloneNote(n));
    for (const p of Object.values(snapshot.pending)) this.mem.pending.set(p.noteId, clonePending(p));
    this.mem.setting = snapshot.setting ? structuredClone(snapshot.setting) : null;
    this.mem.meta = { ...DEFAULT_META, ...snapshot.meta };
  }

  emit(op: StoreOp): void {
    this.transport?.sendOp(op);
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
  hasNotes(): boolean {
    return this.mem.notes.size > 0;
  }
  /** 只读快照：返回新数组，未改动的笔记对象复用（调用方不得修改笔记对象） */
  listNotesReadonly(): LocalNote[] {
    const out: LocalNote[] = [];
    for (const n of this.mem.notes.values()) {
      let cached = this.readonlyCache.get(n.id);
      if (!cached) {
        cached = cloneNote(n);
        this.readonlyCache.set(n.id, cached);
      }
      out.push(cached);
    }
    return out;
  }
  noteRevision(): number {
    return this.noteRev;
  }
  putNote(note: LocalNote): void {
    this.noteRev += 1;
    this.mem.putNote(note);
    this.readonlyCache.delete(note.id);
    this.emit({ type: 'putNote', note });
  }
  deleteNote(id: string): void {
    this.noteRev += 1;
    this.mem.deleteNote(id);
    this.readonlyCache.delete(id);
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
  resetLocalData(): void {
    this.load({ notes: {}, pending: {}, setting: null, meta: { ...DEFAULT_META } });
    this.clearDocs?.();
    this.emit({ type: 'clearAll' });
  }

  searchNotes(query: string): Promise<SearchResult[]> {
    if (!this.transport) return Promise.resolve([]);
    return this.transport.search(query);
  }

  searchDocs(query: string): Promise<DocSearchHit[]> {
    if (this.transport?.searchDocs) return this.transport.searchDocs(query);
    return Promise.resolve(searchDocsInMemory(this.listDocs(), this.listKbs(), query));
  }

  recordHistory(noteId: string, content: string, savedAt: number): void {
    const list = this.recentHistory.get(noteId) ?? [];
    list.unshift({ id: -this.historySeq, content, savedAt });
    this.historySeq += 1;
    if (list.length > 30) list.length = 30;
    this.recentHistory.set(noteId, list);
    this.emit({ type: 'putHistory', noteId, content, savedAt });
  }

  async listHistory(noteId: string): Promise<NoteHistoryEntry[]> {
    const cached = this.recentHistory.get(noteId) ?? [];
    const persisted = this.transport ? await this.transport.listHistory(noteId) : [];
    const seen = new Set<string>();
    const merged: NoteHistoryEntry[] = [];
    for (const e of [...cached, ...persisted]) {
      const key = `${e.savedAt}\u0000${e.content}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(e);
    }
    merged.sort((a, b) => b.savedAt - a.savedAt || b.id - a.id);
    return merged.slice(0, 30);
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
    this.clearDocs?.();
    this.emit({ type: 'clearAll' });
  }

  clearImageCache(): number {
    this.emit({ type: 'clearImageCache' });
    return 0;
  }

  abstract close(): void;
}
