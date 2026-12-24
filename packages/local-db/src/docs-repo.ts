/** 本地知识库/文档表读写（M66-03）：SQL 列别名直接对齐 LocalKb / LocalDoc 字段。 */
import type { LocalDoc, LocalKb } from '@note/sync';
import type { SqlExecutor } from './types.ts';

const KB_SELECT = `SELECT id, title, description, icon, sort_order AS sortOrder, pinned, created_at AS createdAt,
  updated_at AS updatedAt, deleted_at AS deletedAt, server_rev AS serverRev, dirty,
  local_edit_seq AS localEditSeq, never_synced AS neverSynced FROM knowledge_bases`;
const DOC_SELECT = `SELECT id, kb_id AS kbId, parent_id AS parentId, title, content, icon,
  attachments_json AS attachments, sort_order AS sortOrder, pinned, created_at AS createdAt,
  client_created_at AS clientCreatedAt, updated_at AS updatedAt, deleted_at AS deletedAt,
  conflict_of AS conflictOf, server_rev AS serverRev, dirty, local_edit_seq AS localEditSeq,
  never_synced AS neverSynced FROM docs`;

type KbRow = Omit<LocalKb, 'pinned' | 'dirty' | 'neverSynced'> & { pinned: number; dirty: number; neverSynced: number };
type DocRow = Omit<LocalDoc, 'attachmentIds' | 'pinned' | 'dirty' | 'neverSynced'> & {
  attachments: string; pinned: number; dirty: number; neverSynced: number;
};

const toKb = (r: KbRow): LocalKb => ({ ...r, pinned: r.pinned === 1, dirty: r.dirty === 1, neverSynced: r.neverSynced === 1 });
const toDoc = (r: DocRow): LocalDoc => {
  const { attachments, ...rest } = r;
  let ids: string[] = [];
  try {
    const v: unknown = JSON.parse(attachments);
    if (Array.isArray(v)) ids = v.filter((x): x is string => typeof x === 'string');
  } catch { /* 损坏视为空 */ }
  return { ...rest, attachmentIds: ids, pinned: r.pinned === 1, dirty: r.dirty === 1, neverSynced: r.neverSynced === 1 };
};

const kbValues = (k: LocalKb) => [
  k.id, k.title, k.description, k.icon, k.sortOrder, +k.pinned, k.createdAt, k.updatedAt, k.deletedAt,
  k.serverRev, +k.dirty, k.localEditSeq, +k.neverSynced, k.serverRev,
];
const docValues = (d: LocalDoc) => [
  d.id, d.kbId, d.parentId, d.title, d.content, d.icon, JSON.stringify(d.attachmentIds), d.sortOrder,
  +d.pinned, d.createdAt, d.clientCreatedAt, d.updatedAt, d.deletedAt, d.conflictOf, d.serverRev,
  +d.dirty, d.localEditSeq, +d.neverSynced, d.serverRev,
];
const q = (n: number) => Array(n).fill('?').join(',');

export const getKb = (ex: SqlExecutor, id: string): LocalKb | null => {
  const r = ex.all<KbRow>(`${KB_SELECT} WHERE id = ?`, [id])[0];
  return r ? toKb(r) : null;
};
export const listKbs = (ex: SqlExecutor): LocalKb[] =>
  ex.all<KbRow>(`${KB_SELECT} ORDER BY sort_order, created_at, id`).map(toKb);
export const listDirtyKbs = (ex: SqlExecutor): LocalKb[] =>
  ex.all<KbRow>(`${KB_SELECT} WHERE dirty = 1 ORDER BY local_edit_seq, updated_at`).map(toKb);
export const upsertKbRow = (ex: SqlExecutor, kb: LocalKb): void =>
  void ex.run(
    `INSERT OR REPLACE INTO knowledge_bases (id, title, description, icon, sort_order, pinned, created_at, updated_at, deleted_at, server_rev, dirty, local_edit_seq, never_synced, rev, last_device_id)
     VALUES (${q(14)}, '')`,
    kbValues(kb),
  );
export const deleteKbRow = (ex: SqlExecutor, id: string): void => void ex.run('DELETE FROM knowledge_bases WHERE id = ?', [id]);

export const getDoc = (ex: SqlExecutor, id: string): LocalDoc | null => {
  const r = ex.all<DocRow>(`${DOC_SELECT} WHERE id = ?`, [id])[0];
  return r ? toDoc(r) : null;
};
export const listDocs = (ex: SqlExecutor): LocalDoc[] =>
  ex.all<DocRow>(`${DOC_SELECT} ORDER BY kb_id, parent_id, sort_order, id`).map(toDoc);
export const listDirtyDocs = (ex: SqlExecutor): LocalDoc[] =>
  ex.all<DocRow>(`${DOC_SELECT} WHERE dirty = 1 ORDER BY local_edit_seq, updated_at`).map(toDoc);
export const deleteDocRow = (ex: SqlExecutor, id: string): void => void ex.run('DELETE FROM docs WHERE id = ?', [id]);
export const docRowId = (ex: SqlExecutor, id: string): number | null =>
  ex.all<{ rowid: number }>('SELECT rowid FROM docs WHERE id = ?', [id])[0]?.rowid ?? null;

/** 插入或更新文档行并返回 rowid 与旧标题/正文（内容变更时调用方维护 docs_fts） */
export function upsertDocRow(ex: SqlExecutor, doc: LocalDoc): { rowid: number; prev: { title: string; content: string } | null } {
  const prev = ex.all<{ rowid: number; title: string; content: string }>(
    'SELECT rowid, title, content FROM docs WHERE id = ?',
    [doc.id],
  )[0];
  const vals = docValues(doc);
  if (prev) {
    ex.run(
      `UPDATE docs SET kb_id=?, parent_id=?, title=?, content=?, icon=?, attachments_json=?, sort_order=?, pinned=?, created_at=?,
       client_created_at=?, updated_at=?, deleted_at=?, conflict_of=?, server_rev=?, dirty=?, local_edit_seq=?, never_synced=?, rev=?
       WHERE id=?`,
      [...vals.slice(1), doc.id],
    );
    return { rowid: prev.rowid, prev: { title: prev.title, content: prev.content } };
  }
  ex.run(
    `INSERT INTO docs (id, kb_id, parent_id, title, content, icon, attachments_json, sort_order, pinned, created_at, client_created_at, updated_at, deleted_at, conflict_of, server_rev, dirty, local_edit_seq, never_synced, rev, last_device_id)
     VALUES (${q(vals.length)}, '')`,
    vals,
  );
  return { rowid: docRowId(ex, doc.id) ?? 0, prev: null };
}
