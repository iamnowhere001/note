/** 本机版本历史（M6-07）：设备本地，不参与同步；每张卡片保留最近 HISTORY_LIMIT 个旧版本。 */
import type { NoteHistoryEntry } from '@note/sync';
import type { SqlExecutor } from './types.ts';

export const HISTORY_LIMIT = 30;

interface HistoryRow {
  id: number;
  content: string;
  saved_at: number;
}

export function addHistory(exec: SqlExecutor, noteId: string, content: string, savedAt: number): void {
  exec.run('INSERT INTO note_history (note_id, content, saved_at) VALUES (?, ?, ?)', [noteId, content, savedAt]);
  exec.run(
    `DELETE FROM note_history
     WHERE note_id = ? AND id NOT IN (
       SELECT id FROM note_history WHERE note_id = ? ORDER BY saved_at DESC, id DESC LIMIT ?
     )`,
    [noteId, noteId, HISTORY_LIMIT],
  );
}

export function listHistory(exec: SqlExecutor, noteId: string, limit = HISTORY_LIMIT): NoteHistoryEntry[] {
  const rows = exec.all<HistoryRow>(
    'SELECT id, content, saved_at FROM note_history WHERE note_id = ? ORDER BY saved_at DESC, id DESC LIMIT ?',
    [noteId, limit],
  );
  return rows.map((r) => ({ id: r.id, content: r.content, savedAt: r.saved_at }));
}

export function deleteHistory(exec: SqlExecutor, noteId: string): void {
  exec.run('DELETE FROM note_history WHERE note_id = ?', [noteId]);
}
