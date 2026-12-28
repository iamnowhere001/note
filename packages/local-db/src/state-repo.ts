/** pending_mutations / settings / local_meta / drafts 读写。 */
import { DEFAULT_META, type DocPendingMutation, type LocalSetting, type PendingMutation, type SyncMeta } from '@note/sync';
import type { SqlExecutor } from './types.ts';

interface PendingRow {
  mutation_id: string;
  note_id: string;
  base_rev: number;
  edit_seq: number;
  payload_json: string;
  created_at: number;
  kind: string;
}

function rowToPending(row: PendingRow): PendingMutation {
  return {
    mutationId: row.mutation_id,
    noteId: row.note_id,
    baseRev: row.base_rev,
    editSeq: row.edit_seq,
    ...(row.kind === 'delete' ? { kind: 'delete' as const } : {}),
    payload: JSON.parse(row.payload_json) as PendingMutation['payload'],
    createdAt: row.created_at,
  };
}

export function getPending(exec: SqlExecutor, noteId: string): PendingMutation | null {
  const rows = exec.all<PendingRow>(
    "SELECT * FROM pending_mutations WHERE note_id = ? AND entity_type = 'note' ORDER BY created_at DESC LIMIT 1",
    [noteId],
  );
  const row = rows[0];
  return row ? rowToPending(row) : null;
}

export function listPending(exec: SqlExecutor): PendingMutation[] {
  return exec
    .all<PendingRow>("SELECT * FROM pending_mutations WHERE entity_type = 'note' ORDER BY created_at ASC")
    .map(rowToPending);
}

export function putPending(exec: SqlExecutor, p: PendingMutation): void {
  exec.run("DELETE FROM pending_mutations WHERE note_id = ? AND entity_type = 'note'", [p.noteId]);
  exec.run(
    `INSERT INTO pending_mutations (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind, entity_type)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'note')`,
    [p.mutationId, p.noteId, p.baseRev, p.editSeq, JSON.stringify(p.payload), p.createdAt, p.kind ?? 'put'],
  );
}

export function deletePending(exec: SqlExecutor, noteId: string): void {
  exec.run("DELETE FROM pending_mutations WHERE note_id = ? AND entity_type = 'note'", [noteId]);
}

interface DocPendingRow {
  mutation_id: string;
  note_id: string;
  entity_type: string;
  base_rev: number;
  edit_seq: number;
  payload_json: string;
  created_at: number;
  kind: string;
}

function rowToDocPending(row: DocPendingRow): DocPendingMutation {
  return {
    mutationId: row.mutation_id,
    entityType: row.entity_type === 'kb' ? 'kb' : 'doc',
    entityId: row.note_id,
    baseRev: row.base_rev,
    editSeq: row.edit_seq,
    kind: row.kind === 'delete' ? 'delete' : 'put',
    payload: JSON.parse(row.payload_json) as DocPendingMutation['payload'],
    createdAt: row.created_at,
  };
}

const DOC_PENDING_COLUMNS = 'mutation_id, note_id, entity_type, base_rev, edit_seq, payload_json, created_at, kind';

export function getDocPending(exec: SqlExecutor, entityId: string): DocPendingMutation | null {
  const row = exec.all<DocPendingRow>(
    `SELECT ${DOC_PENDING_COLUMNS} FROM pending_mutations
     WHERE note_id = ? AND entity_type IN ('kb', 'doc') ORDER BY created_at DESC LIMIT 1`,
    [entityId],
  )[0];
  return row ? rowToDocPending(row) : null;
}

export function listDocPending(exec: SqlExecutor): DocPendingMutation[] {
  return exec
    .all<DocPendingRow>(
      `SELECT ${DOC_PENDING_COLUMNS} FROM pending_mutations
       WHERE entity_type IN ('kb', 'doc') ORDER BY created_at ASC`,
    )
    .map(rowToDocPending);
}

export function putDocPending(exec: SqlExecutor, p: DocPendingMutation): void {
  exec.run('DELETE FROM pending_mutations WHERE note_id = ? AND entity_type = ?', [p.entityId, p.entityType]);
  exec.run(
    `INSERT INTO pending_mutations (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind, entity_type)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [p.mutationId, p.entityId, p.baseRev, p.editSeq, JSON.stringify(p.payload), p.createdAt, p.kind, p.entityType],
  );
}

export function deleteDocPending(exec: SqlExecutor, entityId: string): void {
  exec.run("DELETE FROM pending_mutations WHERE note_id = ? AND entity_type IN ('kb', 'doc')", [entityId]);
}

interface SettingRow {
  value_json: string;
  rev: number;
  dirty: number;
  local_edit_seq: number;
  pending_json: string | null;
}

export function getSetting(exec: SqlExecutor): LocalSetting | null {
  const rows = exec.all<SettingRow>(
    'SELECT value_json, rev, dirty, local_edit_seq, pending_json FROM settings WHERE id = 1',
  );
  const row = rows[0];
  if (!row) return null;
  let value: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(row.value_json);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) value = parsed as Record<string, unknown>;
  } catch {
    value = {};
  }
  let pending: PendingMutation | null = null;
  if (row.pending_json) {
    try {
      pending = JSON.parse(row.pending_json) as PendingMutation;
    } catch {
      pending = null;
    }
  }
  return {
    value,
    serverRev: row.rev ?? 0,
    dirty: row.dirty === 1,
    localEditSeq: row.local_edit_seq ?? 0,
    pending,
  };
}

export function putSetting(exec: SqlExecutor, s: LocalSetting): void {
  exec.run(
    `INSERT INTO settings (id, value_json, rev, updated_at, dirty, local_edit_seq, pending_json)
     VALUES (1, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       value_json = excluded.value_json,
       rev = excluded.rev,
       updated_at = excluded.updated_at,
       dirty = excluded.dirty,
       local_edit_seq = excluded.local_edit_seq,
       pending_json = excluded.pending_json`,
    [
      JSON.stringify(s.value),
      s.serverRev,
      Date.now(),
      s.dirty ? 1 : 0,
      s.localEditSeq,
      s.pending ? JSON.stringify(s.pending) : null,
    ],
  );
}

const META_KEY = 'sync_meta';

export function getMeta(exec: SqlExecutor): SyncMeta {
  const rows = exec.all<{ value: string }>('SELECT value FROM local_meta WHERE key = ?', [META_KEY]);
  const raw = rows[0]?.value;
  if (!raw) return { ...DEFAULT_META };
  try {
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    return { ...DEFAULT_META, ...parsed };
  } catch {
    return { ...DEFAULT_META };
  }
}

export function putMeta(exec: SqlExecutor, meta: SyncMeta): void {
  exec.run(
    "INSERT INTO local_meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [META_KEY, JSON.stringify(meta)],
  );
}

export function getDraft(exec: SqlExecutor, key: string): string {
  const rows = exec.all<{ content: string }>('SELECT content FROM drafts WHERE key = ?', [key]);
  return rows[0]?.content ?? '';
}

export function putDraft(exec: SqlExecutor, key: string, content: string, now = Date.now()): void {
  exec.run(
    `INSERT INTO drafts (key, content, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at`,
    [key, content, now],
  );
}

export function deleteDraft(exec: SqlExecutor, key: string): void {
  exec.run('DELETE FROM drafts WHERE key = ?', [key]);
}

export function getLocalMeta(exec: SqlExecutor, key: string): string | null {
  const row = exec.all<{ value: string }>('SELECT value FROM local_meta WHERE key = ?', [key])[0];
  return row?.value ?? null;
}

export function listLocalMeta(exec: SqlExecutor): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of exec.all<{ key: string; value: string }>('SELECT key, value FROM local_meta')) out[row.key] = row.value;
  return out;
}

export function putLocalMeta(exec: SqlExecutor, key: string, value: string): void {
  exec.run(
    'INSERT INTO local_meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

/** 仅清笔记域（备份/快照导入）：保留文档域表、文档待发与文档同步/本地偏好元数据（ADR-0061） */
export function clearNoteDomainData(exec: SqlExecutor): void {
  for (const table of ['notes_fts', 'note_tags', 'tags', 'notes', 'note_history', 'settings', 'drafts']) {
    exec.exec(`DELETE FROM ${table}`);
  }
  exec.exec("DELETE FROM pending_mutations WHERE entity_type = 'note'");
  exec.run('DELETE FROM local_meta WHERE key = ?', ['sync_meta']);
}

export function clearAllData(exec: SqlExecutor): void {
  for (const table of [
    'notes_fts',
    'note_tags',
    'tags',
    'notes',
    'note_history',
    'docs_fts',
    'docs',
    'knowledge_bases',
    'doc_history',
    'pending_mutations',
    'settings',
    'drafts',
  ]) {
    exec.exec(`DELETE FROM ${table}`);
  }
  // 保留 schema_version：清空业务数据后重开本地库不应重跑非幂等迁移（CREATE/ALTER TABLE）
  exec.exec("DELETE FROM local_meta WHERE key != 'schema_version'");
}
