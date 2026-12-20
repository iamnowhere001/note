/** notes 表读写：LocalNote ↔ SQL 行映射。派生索引（tags / notes_fts）在 tags-index.ts 维护。 */
import type { LocalNote } from '@note/sync';
import type { SqlExecutor, SqlValue } from './types.ts';

export const NOTE_COLUMNS =
  'id, content, created_at, client_created_at, updated_at, pinned, deleted_at, conflict_of, attachments_json, server_rev, dirty, local_edit_seq, never_synced, unlock_at';

export interface NoteRow {
  id: string;
  content: string;
  created_at: number;
  client_created_at: number;
  updated_at: number;
  pinned: number;
  deleted_at: number | null;
  conflict_of: string | null;
  attachments_json: string;
  server_rev: number;
  dirty: number;
  local_edit_seq: number;
  never_synced: number;
  unlock_at: number | null;
}

export function parseAttachments(json: string): string[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    return [];
  }
}

export function rowToNote(row: NoteRow): LocalNote {
  return {
    id: row.id,
    content: row.content,
    createdAt: row.created_at,
    clientCreatedAt: row.client_created_at,
    updatedAt: row.updated_at,
    pinned: row.pinned === 1,
    deletedAt: row.deleted_at,
    conflictOf: row.conflict_of,
    attachmentIds: parseAttachments(row.attachments_json),
    unlockAt: row.unlock_at ?? null,
    serverRev: row.server_rev,
    dirty: row.dirty === 1,
    localEditSeq: row.local_edit_seq,
    neverSynced: row.never_synced === 1,
  };
}

export function noteToParams(note: LocalNote): SqlValue[] {
  return [
    note.id,
    note.content,
    note.createdAt,
    note.clientCreatedAt,
    note.updatedAt,
    note.pinned ? 1 : 0,
    note.deletedAt,
    note.conflictOf,
    JSON.stringify(note.attachmentIds),
    note.serverRev,
    note.dirty ? 1 : 0,
    note.localEditSeq,
    note.neverSynced ? 1 : 0,
    note.unlockAt ?? null,
  ];
}

export function getNote(exec: SqlExecutor, id: string): LocalNote | null {
  const rows = exec.all<NoteRow>(`SELECT ${NOTE_COLUMNS} FROM notes WHERE id = ?`, [id]);
  const row = rows[0];
  return row ? rowToNote(row) : null;
}

export function listNotes(exec: SqlExecutor): LocalNote[] {
  return exec
    .all<NoteRow>(`SELECT ${NOTE_COLUMNS} FROM notes ORDER BY created_at DESC, id ASC`)
    .map(rowToNote);
}

export function listDirtyNotes(exec: SqlExecutor): LocalNote[] {
  return exec
    .all<NoteRow>(`SELECT ${NOTE_COLUMNS} FROM notes WHERE dirty = 1 ORDER BY local_edit_seq ASC, updated_at ASC`)
    .map(rowToNote);
}

export function upsertNoteRow(exec: SqlExecutor, note: LocalNote): void {
  exec.run(
    `INSERT INTO notes (${NOTE_COLUMNS}, rev, last_device_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '')
     ON CONFLICT(id) DO UPDATE SET
       content = excluded.content,
       created_at = excluded.created_at,
       client_created_at = excluded.client_created_at,
       updated_at = excluded.updated_at,
       pinned = excluded.pinned,
       deleted_at = excluded.deleted_at,
       conflict_of = excluded.conflict_of,
       attachments_json = excluded.attachments_json,
       server_rev = excluded.server_rev,
       dirty = excluded.dirty,
       local_edit_seq = excluded.local_edit_seq,
       never_synced = excluded.never_synced,
       unlock_at = excluded.unlock_at`,
    [...noteToParams(note), note.serverRev],
  );
}

export function deleteNoteRow(exec: SqlExecutor, id: string): void {
  exec.run('DELETE FROM notes WHERE id = ?', [id]);
}

export function noteRowId(exec: SqlExecutor, id: string): number | null {
  const rows = exec.all<{ rid: number }>('SELECT rowid AS rid FROM notes WHERE id = ?', [id]);
  return rows[0]?.rid ?? null;
}
