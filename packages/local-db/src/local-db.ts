/** LocalDb：SQLite 本地库实现 NoteStore（WASM / 未来 Rust 共用同一契约）。 */
import type {
  DocHistoryEntry,
  DocPendingMutation,
  DocsStore,
  LocalDoc,
  LocalKb,
  LocalNote,
  LocalSetting,
  NoteHistoryEntry,
  NoteStore,
  PendingMutation,
  SyncMeta,
} from '@note/sync';
import { addHistory, deleteHistory, listHistory } from './history-repo.ts';
import { addDocHistory, deleteAllDocHistory, deleteDocHistory, listDocHistory, renameDocHistory } from './doc-history-repo.ts';
import { removeDocIndex, reindexDoc } from './docs-index.ts';
import {
  deleteDocRow,
  deleteKbRow,
  docRowId,
  getDoc,
  getKb,
  listDirtyDocs,
  listDirtyKbs,
  listDocs,
  listKbs,
  upsertDocRow,
  upsertKbRow,
} from './docs-repo.ts';
import { applyMigrations, schemaVersion } from './migrations.ts';
import {
  deleteNoteRow,
  getNote,
  listDirtyNotes,
  listNotes,
  noteRowId,
  upsertNoteRowWithRowId,
} from './notes-repo.ts';
import { searchNotesInDb, type SearchHit } from './search.ts';
import { searchDocsInDb, type DocSearchHit } from './docs-search.ts';
import {
  clearAllData,
  deleteDraft,
  deleteDocPending,
  deletePending,
  getDocPending,
  getDraft,
  getLocalMeta,
  listLocalMeta,
  getMeta,
  getPending,
  getSetting,
  listDocPending,
  listPending,
  putDocPending,
  putDraft,
  putLocalMeta,
  putMeta,
  putPending,
  putSetting,
} from './state-repo.ts';
import { listTags, reindexNote, removeNoteIndex } from './tags-index.ts';
import type { SqlExecutor } from './types.ts';

export type BatchResult<T> = { ok: true; value: T } | { ok: false; error: unknown };

export class LocalDb implements NoteStore, DocsStore {
  private txDepth = 0;
  private batching = 0;

  constructor(readonly exec: SqlExecutor) {
    applyMigrations(exec);
  }

  /** 保存点事务：可嵌套；异常时回滚到保存点并继续抛出。按嵌套深度复用 SQL，命中语句缓存 */
  transaction<T>(fn: () => T): T {
    const depth = this.txDepth;
    const name = `note_sp_${depth}`;
    this.txDepth = depth + 1;
    try {
      this.exec.run(`SAVEPOINT ${name}`);
    } catch (err) {
      this.txDepth = depth;
      throw err;
    }
    try {
      const result = fn();
      this.exec.run(`RELEASE ${name}`);
      return result;
    } catch (err) {
      this.exec.run(`ROLLBACK TO ${name}`);
      this.exec.run(`RELEASE ${name}`);
      throw err;
    } finally {
      this.txDepth = depth;
    }
  }

  /** 批量写：整批共享一次外层提交，逐条仍用保存点隔离失败；单条不额外包外层 */
  runBatch<T>(tasks: ReadonlyArray<() => T>): BatchResult<T>[] {
    if (tasks.length === 0) return [];
    if (tasks.length === 1) return [this.runIsolated(tasks[0]!)];
    return this.transaction(() => tasks.map((task) => this.runIsolated(task)));
  }

  private runIsolated<T>(task: () => T): BatchResult<T> {
    this.batching += 1;
    try {
      return { ok: true, value: this.transaction(task) };
    } catch (error) {
      return { ok: false, error };
    } finally {
      this.batching -= 1;
    }
  }

  private write<T>(fn: () => T): T {
    return this.batching > 0 ? fn() : this.transaction(fn);
  }

  getNote(id: string): LocalNote | null {
    return getNote(this.exec, id);
  }

  listNotes(): LocalNote[] {
    return listNotes(this.exec);
  }

  putNote(note: LocalNote): void {
    this.write(() => {
      // 只有正文变化才需要重建 FTS 与标签索引；置顶/回收站/同步元数据更新跳过昂贵分词与派生写入
      const previous = this.exec.all<{ content: string }>('SELECT content FROM notes WHERE id = ?', [note.id])[0];
      const rowid = upsertNoteRowWithRowId(this.exec, note);
      if (rowid !== null && (previous === undefined || previous.content !== note.content)) {
        reindexNote(this.exec, rowid, note.id, note.content);
      }
    });
  }

  deleteNote(id: string): void {
    this.write(() => {
      const rowid = noteRowId(this.exec, id);
      if (rowid !== null) removeNoteIndex(this.exec, rowid, id);
      deleteNoteRow(this.exec, id);
      deleteHistory(this.exec, id);
    });
  }

  recordHistory(noteId: string, content: string, savedAt: number): void {
    this.write(() => addHistory(this.exec, noteId, content, savedAt));
  }

  listHistoryEntries(noteId: string, limit = 30): NoteHistoryEntry[] {
    return listHistory(this.exec, noteId, limit);
  }

  listDirtyNotes(): LocalNote[] {
    return listDirtyNotes(this.exec);
  }

  getPending(noteId: string): PendingMutation | null {
    return getPending(this.exec, noteId);
  }

  putPending(p: PendingMutation): void {
    this.write(() => putPending(this.exec, p));
  }

  deletePending(noteId: string): void {
    this.write(() => deletePending(this.exec, noteId));
  }

  listPending(): PendingMutation[] {
    return listPending(this.exec);
  }

  getSetting(): LocalSetting | null {
    return getSetting(this.exec);
  }

  putSetting(s: LocalSetting): void {
    this.write(() => putSetting(this.exec, s));
  }

  getMeta(): SyncMeta {
    return getMeta(this.exec);
  }

  putMeta(meta: SyncMeta): void {
    this.write(() => putMeta(this.exec, meta));
  }

  searchNotes(query: string): SearchHit[] {
    return searchNotesInDb(this.exec, query);
  }

  searchDocs(query: string): DocSearchHit[] {
    return searchDocsInDb(this.exec, query);
  }

  listTags(): Array<{ key: string; name: string; count: number }> {
    return listTags(this.exec);
  }

  getDraft(key: string): string {
    return getDraft(this.exec, key);
  }

  putDraft(key: string, content: string): void {
    this.write(() => putDraft(this.exec, key, content));
  }

  deleteDraft(key: string): void {
    this.write(() => deleteDraft(this.exec, key));
  }

  clearAll(): void {
    this.write(() => clearAllData(this.exec));
  }

  resetLocalData(): void {
    this.write(() => clearAllData(this.exec));
  }

  /** 清空本地图片缓存元数据（配额不足时的引导动作）；返回清理条数 */
  clearImageCache(): number {
    return this.write(() => this.exec.run('DELETE FROM attachments WHERE local_path IS NOT NULL'));
  }

  getKb(id: string): LocalKb | null {
    return getKb(this.exec, id);
  }

  listKbs(): LocalKb[] {
    return listKbs(this.exec);
  }

  putKb(kb: LocalKb): void {
    this.write(() => upsertKbRow(this.exec, kb));
  }

  deleteKb(id: string): void {
    this.write(() => deleteKbRow(this.exec, id));
  }

  listDirtyKbs(): LocalKb[] {
    return listDirtyKbs(this.exec);
  }

  getDoc(id: string): LocalDoc | null {
    return getDoc(this.exec, id);
  }

  listDocs(): LocalDoc[] {
    return listDocs(this.exec);
  }

  putDoc(doc: LocalDoc): void {
    this.write(() => {
      const { rowid, prev } = upsertDocRow(this.exec, doc);
      if (rowid > 0 && (!prev || prev.title !== doc.title || prev.content !== doc.content)) {
        reindexDoc(this.exec, rowid, doc);
      }
    });
  }

  deleteDoc(id: string): void {
    this.write(() => {
      const rowid = docRowId(this.exec, id);
      if (rowid !== null) removeDocIndex(this.exec, rowid);
      deleteDocRow(this.exec, id);
      deleteAllDocHistory(this.exec, id);
    });
  }

  listDirtyDocs(): LocalDoc[] {
    return listDirtyDocs(this.exec);
  }

  getDocPending(entityId: string): DocPendingMutation | null {
    return getDocPending(this.exec, entityId);
  }

  putDocPending(p: DocPendingMutation): void {
    this.write(() => putDocPending(this.exec, p));
  }

  deleteDocPending(entityId: string): void {
    this.write(() => deleteDocPending(this.exec, entityId));
  }

  listDocPending(): DocPendingMutation[] {
    return listDocPending(this.exec);
  }

  getLocalMeta(key: string): string | null {
    return getLocalMeta(this.exec, key);
  }

  putLocalMeta(key: string, value: string): void {
    this.write(() => putLocalMeta(this.exec, key, value));
  }

  listLocalMeta(): Record<string, string> {
    return listLocalMeta(this.exec);
  }

  recordDocHistory(docId: string, title: string, content: string, savedAt: number, opts?: { forceNew?: boolean }): void {
    this.write(() => addDocHistory(this.exec, docId, title, content, savedAt, opts?.forceNew === true));
  }

  listDocHistory(docId: string, limit = 30): DocHistoryEntry[] {
    return listDocHistory(this.exec, docId, limit);
  }

  renameDocHistory(id: number, name: string | null): void {
    this.write(() => renameDocHistory(this.exec, id, name));
  }

  deleteDocHistory(id: number): void {
    this.write(() => deleteDocHistory(this.exec, id));
  }

  resetDocsData(): void {
    this.write(() => {
      this.exec.exec('DELETE FROM docs_fts');
      this.exec.exec('DELETE FROM docs');
      this.exec.exec('DELETE FROM knowledge_bases');
      this.exec.exec('DELETE FROM doc_history');
      this.exec.exec("DELETE FROM pending_mutations WHERE entity_type IN ('kb', 'doc')");
      this.exec.run('DELETE FROM local_meta WHERE key NOT IN (?, ?)', ['sync_meta', 'schema_version']);
    });
  }

  getSchemaVersion(): number {
    return schemaVersion(this.exec);
  }

  close(): void {
    this.exec.close?.();
  }
}
