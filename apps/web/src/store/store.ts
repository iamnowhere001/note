/**
 * Web 端 localStorage 适配器（M0 过渡实现 / 不支持 OPFS 时的明确回退）。
 * 数据 shape 与 @note/sync 的 NoteStore 完全一致：notes / pending / setting / meta。
 */
import { searchDocsInMemory } from '@note/core';
import { cloneNote, clonePending, DEFAULT_META, type DocHistoryEntry, type DocPendingMutation, type LocalDoc, type LocalKb, type LocalNote, type LocalSetting, type NoteHistoryEntry, type PendingMutation, type SyncMeta } from '@note/sync';
import { LocalDocsStore } from './local-storage-docs.ts';
import { emptySnapshot, parseBackupJson, serializeSnapshot, type StoreSnapshot } from '../domain/transfer/snapshot.ts';
import { searchNotes as searchNotesView } from '../domain/notes/view.ts';
import { defaultStorage } from '../domain/common/storage.ts';
import type { DocSearchHit, SearchResult, WebNoteStore } from './web-store.ts';

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; message?: unknown };
  return e.name === 'QuotaExceededError' || /quota/i.test(typeof e.message === 'string' ? e.message : '');
}

export class LocalStorageNoteStore implements WebNoteStore {
  readonly kind = 'localStorage' as const;
  private state: StoreSnapshot;
  private history: Record<string, NoteHistoryEntry[]> = {};
  private historySeq = 1;
  private readonly historyKey: string;
  private readonly docs: LocalDocsStore;
  private readonly key: string;
  private readonly storage: Storage | null;
  private readonly storageListeners = new Set<(full: boolean) => void>();
  private full = false;

  constructor(namespace = 'note.local.v1') {
    this.key = namespace;
    this.historyKey = `${namespace}.history`;
    this.storage = defaultStorage();
    this.state = this.load();
    this.history = this.loadHistory();
    this.docs = new LocalDocsStore(namespace, this.storage);
  }

  private loadHistory(): Record<string, NoteHistoryEntry[]> {
    try {
      const raw = this.storage?.getItem(this.historyKey);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, NoteHistoryEntry[]>;
      if (!parsed || typeof parsed !== 'object') return {};
      let maxId = 0;
      for (const list of Object.values(parsed)) {
        if (!Array.isArray(list)) continue;
        for (const e of list) if (typeof e.id === 'number' && e.id > maxId) maxId = e.id;
      }
      this.historySeq = maxId + 1;
      return parsed;
    } catch {
      return {};
    }
  }

  private saveHistory(): void {
    try {
      this.storage?.setItem(this.historyKey, JSON.stringify(this.history));
    } catch {
      // 历史是辅助数据，配额不足时不阻塞正文保存
    }
  }

  recordHistory(noteId: string, content: string, savedAt: number): void {
    const list = this.history[noteId] ?? [];
    list.unshift({ id: this.historySeq, content, savedAt });
    this.historySeq += 1;
    if (list.length > 30) list.length = 30;
    this.history[noteId] = list;
    this.saveHistory();
  }

  listHistory(noteId: string): Promise<NoteHistoryEntry[]> {
    const list = this.history[noteId] ?? [];
    return Promise.resolve([...list].sort((a, b) => b.savedAt - a.savedAt || b.id - a.id).slice(0, 30).map((e) => ({ ...e })));
  }

  private load(): StoreSnapshot {
    try {
      const raw = this.storage?.getItem(this.key);
      if (!raw) return emptySnapshot();
      const parsed = JSON.parse(raw) as Partial<StoreSnapshot>;
      if (parsed.v !== 1) return emptySnapshot();
      return {
        v: 1,
        notes: parsed.notes ?? {},
        pending: parsed.pending ?? {},
        setting: parsed.setting ?? null,
        meta: { ...DEFAULT_META, ...(parsed.meta ?? {}) },
      };
    } catch {
      return emptySnapshot();
    }
  }

  private save(): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify(this.state));
    } catch (err) {
      if (isQuotaError(err)) this.setFull(true);
    }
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
    const n = this.state.notes[id];
    return n ? cloneNote(n) : null;
  }
  listNotes(): LocalNote[] {
    return Object.values(this.state.notes).map(cloneNote);
  }
  hasNotes(): boolean {
    return Object.keys(this.state.notes).length > 0;
  }
  putNote(note: LocalNote): void {
    this.state.notes[note.id] = cloneNote(note);
    this.save();
  }
  deleteNote(id: string): void {
    delete this.state.notes[id];
    this.save();
  }
  listDirtyNotes(): LocalNote[] {
    return Object.values(this.state.notes)
      .filter((n) => n.dirty)
      .sort((a, b) => a.localEditSeq - b.localEditSeq || a.updatedAt - b.updatedAt)
      .map(cloneNote);
  }
  getPending(noteId: string): PendingMutation | null {
    const p = this.state.pending[noteId];
    return p ? clonePending(p) : null;
  }
  putPending(p: PendingMutation): void {
    this.state.pending[p.noteId] = clonePending(p);
    this.save();
  }
  deletePending(noteId: string): void {
    delete this.state.pending[noteId];
    this.save();
  }
  listPending(): PendingMutation[] {
    return Object.values(this.state.pending).map(clonePending);
  }
  getSetting(): LocalSetting | null {
    return this.state.setting ? structuredClone(this.state.setting) : null;
  }
  putSetting(s: LocalSetting): void {
    this.state.setting = structuredClone(s);
    this.save();
  }
  getMeta(): SyncMeta {
    return { ...this.state.meta };
  }
  putMeta(meta: SyncMeta): void {
    this.state.meta = { ...meta };
    this.save();
  }

  docRevision(): number {
    return this.docs.revision();
  }

  getKb(id: string): LocalKb | null {
    return this.docs.getKb(id);
  }

  listKbs(): LocalKb[] {
    return this.docs.listKbs();
  }

  putKb(kb: LocalKb): void {
    this.docs.putKb(kb);
  }

  deleteKb(id: string): void {
    this.docs.deleteKb(id);
  }

  listDirtyKbs(): LocalKb[] {
    return this.docs.listDirtyKbs();
  }

  getDoc(id: string): LocalDoc | null {
    return this.docs.getDoc(id);
  }

  listDocs(): LocalDoc[] {
    return this.docs.listDocs();
  }

  putDoc(doc: LocalDoc): void {
    this.docs.putDoc(doc);
  }

  deleteDoc(id: string): void {
    this.docs.deleteDoc(id);
  }

  listDirtyDocs(): LocalDoc[] {
    return this.docs.listDirtyDocs();
  }

  getDocPending(entityId: string): DocPendingMutation | null {
    return this.docs.getDocPending(entityId);
  }

  putDocPending(pending: DocPendingMutation): void {
    this.docs.putDocPending(pending);
  }

  deleteDocPending(entityId: string): void {
    this.docs.deleteDocPending(entityId);
  }

  listDocPending(): DocPendingMutation[] {
    return this.docs.listDocPending();
  }

  getLocalMeta(key: string): string | null {
    return this.docs.getLocalMeta(key);
  }

  putLocalMeta(key: string, value: string): void {
    this.docs.putLocalMeta(key, value);
  }

  recordDocHistory(docId: string, title: string, content: string, savedAt: number, opts?: { forceNew?: boolean }): void {
    this.docs.recordDocHistory(docId, title, content, savedAt, opts);
  }

  listDocHistory(docId: string): DocHistoryEntry[] {
    return this.docs.listDocHistory(docId);
  }

  fetchDocHistory(docId: string): Promise<DocHistoryEntry[]> {
    return this.docs.fetchDocHistory(docId);
  }

  renameDocHistory(id: number, name: string | null): void {
    this.docs.renameDocHistory(id, name);
  }

  deleteDocHistory(id: number): void {
    this.docs.deleteDocHistory(id);
  }

  resetDocsData(): void {
    this.docs.reset();
  }

  searchNotes(query: string): Promise<SearchResult[]> {
    return Promise.resolve(searchNotesView(this.listNotes(), query));
  }

  searchDocs(query: string): Promise<DocSearchHit[]> {
    return Promise.resolve(searchDocsInMemory(this.docs.listDocs(), this.docs.listKbs(), query));
  }

  /** 清空本地缓存（不删云端）；重拉前游标归零、保留服务器地址设置 */
  clearAll(): void {
    this.state = emptySnapshot();
    this.save();
    this.history = {};
    this.saveHistory();
    this.docs.reset();
  }

  clearImageCache(): number {
    let removed = 0;
    try {
      const keys: string[] = [];
      for (let i = 0; i < (this.storage?.length ?? 0); i += 1) {
        const k = this.storage?.key(i);
        if (k && k.startsWith('note.attachment.')) keys.push(k);
      }
      for (const k of keys) {
        this.storage?.removeItem(k);
        removed += 1;
      }
    } catch {
      // ignore
    }
    return removed;
  }

  exportSnapshot(): StoreSnapshot {
    return {
      v: 1,
      notes: structuredClone(this.state.notes),
      pending: structuredClone(this.state.pending),
      setting: structuredClone(this.state.setting),
      meta: { ...this.state.meta },
    };
  }

  importSnapshot(snapshot: StoreSnapshot): { notes: number } {
    this.state = {
      v: 1,
      notes: structuredClone(snapshot.notes),
      pending: structuredClone(snapshot.pending),
      setting: structuredClone(snapshot.setting),
      meta: { ...DEFAULT_META, ...snapshot.meta },
    };
    this.save();
    return { notes: Object.keys(this.state.notes).length };
  }

  /** 导出全部本地数据（JSON 字符串） */
  exportAll(): string {
    const noteOnly: StoreSnapshot = {
      v: 1,
      notes: this.state.notes,
      pending: this.state.pending,
      setting: this.state.setting,
      meta: this.state.meta,
    };
    return serializeSnapshot(noteOnly, new Date().toISOString());
  }

  /** 导入备份（覆盖本地当前数据） */
  importAll(json: string): { notes: number } {
    return this.importSnapshot(parseBackupJson(json));
  }

  close(): void {
    // localStorage 无需关闭
  }
}
