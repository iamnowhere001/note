/** 本机文档历史（ADR-0052）：60s 合并、内容相同不新增、30 条/2MB 上限与旧条稀疏化；bytes 列支持增量裁剪（ADR-0054）。 */
import type { DocHistoryEntry } from '@note/sync';
import type { SqlExecutor } from './types.ts';

const MAX = 2 * 1024 * 1024;
const enc = new TextEncoder();
interface Row { id: number; doc_id: string; title: string; content: string; saved_at: number; name: string | null }
interface LatestRow { id: number; title: string; content: string; saved_at: number; name_bytes: number }
interface BytesRow { id: number; bytes: number }
const toEntry = (r: Row): DocHistoryEntry => ({
  id: r.id, docId: r.doc_id, title: r.title, content: r.content, savedAt: r.saved_at, name: r.name ?? null,
});
const byteLen = (s: string): number => enc.encode(s).length;

export function addDocHistory(ex: SqlExecutor, docId: string, title: string, content: string, savedAt: number, forceNew = false): void {
  const latest = ex.all<LatestRow>(
    `SELECT id, title, content, saved_at, LENGTH(CAST(COALESCE(name, '') AS BLOB)) AS name_bytes
     FROM doc_history WHERE doc_id = ? ORDER BY saved_at DESC, id DESC LIMIT 1`,
    [docId],
  )[0];
  if (latest && latest.title === title && latest.content === content) return;
  if (latest && !forceNew && savedAt >= latest.saved_at && savedAt - latest.saved_at < 60_000) {
    const bytes = byteLen(title) + byteLen(content) + latest.name_bytes;
    ex.run('UPDATE doc_history SET title = ?, content = ?, saved_at = ?, bytes = ? WHERE id = ?', [title, content, savedAt, bytes, latest.id]);
  } else {
    const bytes = byteLen(title) + byteLen(content);
    ex.run('INSERT INTO doc_history(doc_id, title, content, saved_at, bytes) VALUES (?, ?, ?, ?, ?)', [docId, title, content, savedAt, bytes]);
  }
  const total = ex.all<{ n: number; bytes: number }>(
    'SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS bytes FROM doc_history WHERE doc_id = ?',
    [docId],
  )[0]!;
  if (total.n <= 30 && total.bytes <= MAX) return;
  let list = ex.all<BytesRow>(
    'SELECT id, bytes FROM doc_history WHERE doc_id = ? ORDER BY saved_at DESC, id DESC',
    [docId],
  );
  let bytes = total.bytes;
  while (list.length > 30 || bytes > MAX) bytes -= list.pop()!.bytes;
  list = list.filter((_, i) => i < 10 || i % 10 === 0);
  const keep = list.map((e) => e.id);
  if (keep.length === 0) {
    ex.run('DELETE FROM doc_history WHERE doc_id = ?', [docId]);
    return;
  }
  ex.run(
    `DELETE FROM doc_history WHERE doc_id = ? AND id NOT IN (${keep.map(() => '?').join(',')})`,
    [docId, ...keep],
  );
}

export const listDocHistory = (ex: SqlExecutor, docId: string, limit = 30): DocHistoryEntry[] =>
  ex.all<Row>(
    'SELECT id, doc_id, title, content, saved_at, name FROM doc_history WHERE doc_id = ? ORDER BY saved_at DESC, id DESC LIMIT ?',
    [docId, limit],
  ).map(toEntry);
export const renameDocHistory = (ex: SqlExecutor, id: number, name: string | null): void =>
  void ex.run(
    `UPDATE doc_history SET name = ?,
       bytes = bytes - LENGTH(CAST(COALESCE(name, '') AS BLOB)) + LENGTH(CAST(COALESCE(?, '') AS BLOB))
     WHERE id = ?`,
    [name, name, id],
  );
export const deleteDocHistory = (ex: SqlExecutor, id: number): void =>
  void ex.run('DELETE FROM doc_history WHERE id = ?', [id]);
export const deleteAllDocHistory = (ex: SqlExecutor, docId?: string): void => {
  if (docId === undefined) ex.exec('DELETE FROM doc_history');
  else ex.run('DELETE FROM doc_history WHERE doc_id = ?', [docId]);
};
