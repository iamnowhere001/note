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

export class LocalDb implements NoteStore {
  private savepointSeq = 0;

  constructor(readonly exec: SqlExecutor) {
    applyMigrations(exec);
  }

  /** 保存点事务：可嵌套；异常时回滚到保存点并继续抛出 */
  transaction<T>(fn: () => T): T {
    const name = `note_sp_${this.savepointSeq}`;
    this.savepointSeq += 1;
    this.exec.exec(`SAVEPOINT ${name}`);
    try {
      const result = fn();
      this.exec.exec(`RELEASE ${name}`);
      return result;
    } catch (err) {
      this.exec.exec(`ROLLBACK TO ${name}`);
      this.exec.exec(`RELEASE ${name}`);
      throw err;
    }
  }

  getNote(id: string): LocalNote | null {
    return getNote(this.exec, id);
  }

  listNotes(): LocalNote[] {
    return listNotes(this.exec);
  }

  putNote(note: LocalNote): void {
    this.transaction(() => {
      // 只有正文变化才需要重建 FTS 与标签索引；置顶/回收站/同步元数据更新跳过昂贵分词与派生写入
      const previous = this.exec.all<{ content: string }>('SELECT content FROM notes WHERE id = ?', [note.id])[0];
      const rowid = upsertNoteRowWithRowId(this.exec, note);
      if (rowid !== null && (previous === undefined || previous.content !== note.content)) {
        reindexNote(this.exec, rowid, note.id, note.content);
      }
    });
  }

  deleteNote(id: string): void {
    this.transaction(() => {
      const rowid = noteRowId(this.exec, id);
      if (rowid !== null) removeNoteIndex(this.exec, rowid, id);
      deleteNoteRow(this.exec, id);
      deleteHistory(this.exec, id);
    });
  }

  recordHistory(noteId: string, content: string, savedAt: number): void {
    this.transaction(() => addHistory(this.exec, noteId, content, savedAt));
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
    this.transaction(() => putPending(this.exec, p));
  }

  deletePending(noteId: string): void {
    this.transaction(() => deletePending(this.exec, noteId));
  }

  listPending(): PendingMutation[] {
    return listPending(this.exec);
  }

  getSetting(): LocalSetting | null {
    return getSetting(this.exec);
  }

  putSetting(s: LocalSetting): void {
    this.transaction(() => putSetting(this.exec, s));
  }

  getMeta(): SyncMeta {
    return getMeta(this.exec);
  }

  putMeta(meta: SyncMeta): void {
    this.transaction(() => putMeta(this.exec, meta));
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
    this.transaction(() => putDraft(this.exec, key, content));
  }

  deleteDraft(key: string): void {
    this.transaction(() => deleteDraft(this.exec, key));
  }

  clearAll(): void {
    this.transaction(() => clearAllData(this.exec));
  }

  resetLocalData(): void {
    this.transaction(() => clearAllData(this.exec));
  }

  /** 清空本地图片缓存元数据（配额不足时的引导动作）；返回清理条数 */
  clearImageCache(): number {
    return this.transaction(() => this.exec.run('DELETE FROM attachments WHERE local_path IS NOT NULL'));
  }

  getSchemaVersion(): number {
    return schemaVersion(this.exec);
  }

  close(): void {
    this.exec.close?.();
  }
}
