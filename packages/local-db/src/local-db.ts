/** LocalDb：SQLite 本地库实现 NoteStore（WASM / 未来 Rust 共用同一契约）。 */
import type { LocalNote, LocalSetting, NoteHistoryEntry, NoteStore, PendingMutation, SyncMeta } from '@note/sync';
import { addHistory, deleteHistory, listHistory } from './history-repo.ts';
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
import {
  clearAllData,
  deleteDraft,
  deletePending,
  getDraft,
  getMeta,
  getPending,
  getSetting,
  listPending,
  putDraft,
  putMeta,
  putPending,
  putSetting,
} from './state-repo.ts';
import { listTags, reindexNote, removeNoteIndex } from './tags-index.ts';
import type { SqlExecutor } from './types.ts';

export type BatchResult<T> = { ok: true; value: T } | { ok: false; error: unknown };

export class LocalDb implements NoteStore {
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

  getSchemaVersion(): number {
    return schemaVersion(this.exec);
  }

  close(): void {
    this.exec.close?.();
  }
}
