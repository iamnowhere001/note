import type { D1Database } from './types.ts';
import type { ExistingNote } from './adjudicate.ts';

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
  rev: number;
  last_device_id: string;
  unlock_at: number | null;
}

export interface RevisionRow {
  note_id: string;
  rev: number;
  content: string;
  pinned: number;
  deleted_at: number | null;
  attachments_json: string;
  updated_at: number;
  device_id: string;
  unlock_at: number | null;
}

export interface SettingRow {
  id: number;
  value_json: string;
  rev: number;
  updated_at: number;
}

export interface NoteSnapshot {
  id: string;
  content: string;
  createdAt: number;
  clientCreatedAt: number;
  updatedAt: number;
  pinned: boolean;
  deletedAt: number | null;
  conflictOf: string | null;
  attachmentIds: string[];
  /** 时间胶囊解锁时间；null = 普通卡片 */
  unlockAt: number | null;
  rev: number;
}

export function idsOf(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function snapshotOf(row: NoteRow): NoteSnapshot {
  return {
    id: row.id,
    content: row.content,
    createdAt: row.created_at,
    clientCreatedAt: row.client_created_at,
    updatedAt: row.updated_at,
    pinned: row.pinned === 1,
    deletedAt: row.deleted_at,
    conflictOf: row.conflict_of,
    attachmentIds: idsOf(row.attachments_json),
    unlockAt: row.unlock_at ?? null,
    rev: row.rev,
  };
}

export function snapshotOfState(
  id: string,
  state: ExistingNote,
): NoteSnapshot {
  return {
    id,
    content: state.content,
    createdAt: state.createdAt,
    clientCreatedAt: state.clientCreatedAt,
    updatedAt: state.updatedAt,
    pinned: state.pinned,
    deletedAt: state.deletedAt,
    conflictOf: state.conflictOf,
    attachmentIds: state.attachmentIds,
    unlockAt: state.unlockAt,
    rev: state.rev,
  };
}

/** 写入 changes.payload 的快照（客户端 pull 直接应用，不再二次查询） */
export function changePayload(snapshot: NoteSnapshot): string {
  return JSON.stringify({
    id: snapshot.id,
    content: snapshot.content,
    createdAt: snapshot.createdAt,
    clientCreatedAt: snapshot.clientCreatedAt,
    updatedAt: snapshot.updatedAt,
    pinned: snapshot.pinned,
    deletedAt: snapshot.deletedAt,
    conflictOf: snapshot.conflictOf,
    attachmentIds: snapshot.attachmentIds,
    unlockAt: snapshot.unlockAt ?? null,
    rev: snapshot.rev,
  });
}

export function toExisting(row: NoteRow): ExistingNote {
  return {
    id: row.id,
    content: row.content,
    pinned: row.pinned === 1,
    deletedAt: row.deleted_at,
    attachmentIds: idsOf(row.attachments_json),
    rev: row.rev,
    createdAt: row.created_at,
    clientCreatedAt: row.client_created_at,
    updatedAt: row.updated_at,
    conflictOf: row.conflict_of,
    unlockAt: row.unlock_at ?? null,
  };
}

export async function getNote(db: D1Database, id: string): Promise<NoteRow | null> {
  return db.prepare('SELECT * FROM notes WHERE id = ?').bind(id).first<NoteRow>();
}

export async function getRevision(db: D1Database, noteId: string, rev: number): Promise<RevisionRow | null> {
  return db
    .prepare('SELECT * FROM note_revisions WHERE note_id = ? AND rev = ?')
    .bind(noteId, rev)
    .first<RevisionRow>();
}

export async function existingAttachmentIds(db: D1Database, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const placeholders = ids.map(() => '?').join(',');
  const res = await db
    .prepare(`SELECT id FROM attachments WHERE id IN (${placeholders})`)
    .bind(...ids)
    .all<{ id: string }>();
  return new Set(res.results.map((r) => r.id));
}

export async function currentCursor(db: D1Database): Promise<number> {
  const row = await db.prepare('SELECT COALESCE(MAX(seq), 0) AS seq FROM changes').first<{ seq: number }>();
  return row?.seq ?? 0;
}
