/** 本机文档历史（ADR-0052）：60s 合并、内容相同不新增、30 条/2MB 上限与旧条稀疏化。 */
import type { DocHistoryEntry } from '@note/sync';
import type { SqlExecutor } from './types.ts';

const MAX = 2 * 1024 * 1024;
const enc = new TextEncoder();
interface Row { id: number; doc_id: string; title: string; content: string; saved_at: number; name: string | null }
const toEntry = (r: Row): DocHistoryEntry => ({
  id: r.id, docId: r.doc_id, title: r.title, content: r.content, savedAt: r.saved_at, name: r.name ?? null,
});
const rowsOf = (ex: SqlExecutor, docId: string): Row[] =>
  ex.all<Row>('SELECT * FROM doc_history WHERE doc_id = ? ORDER BY saved_at DESC, id DESC', [docId]);
const size = (e: DocHistoryEntry) => enc.encode(e.title).length + enc.encode(e.content).length + enc.encode(e.name ?? '').length;

export function addDocHistory(ex: SqlExecutor, docId: string, title: string, content: string, savedAt: number, forceNew = false): void {
  const rows = rowsOf(ex, docId);
  const latest = rows[0];
  if (latest && latest.title === title && latest.content === content) return;
  let list = rows.map(toEntry);
  if (latest && !forceNew && savedAt >= latest.saved_at && savedAt - latest.saved_at < 60_000) {
    list[0] = { ...list[0]!, title, content, savedAt };
    ex.run('UPDATE doc_history SET title = ?, content = ?, saved_at = ? WHERE id = ?', [title, content, savedAt, latest.id]);
  } else {
    const nextId = ex.all<{ n: number }>('SELECT COALESCE(MAX(id), 0) + 1 AS n FROM doc_history')[0]!.n;
    list = [{ id: nextId, docId, title, content, savedAt, name: null }, ...list];
    ex.run('INSERT INTO doc_history(id, doc_id, title, content, saved_at) VALUES (?, ?, ?, ?, ?)', [
      nextId, docId, title, content, savedAt,
    ]);
  }
  let bytes = list.reduce((s, e) => s + size(e), 0);
  if (list.length <= 30 && bytes <= MAX) return;
  while (list.length > 30 || bytes > MAX) bytes -= size(list.pop()!);
  list = list.filter((_, i) => i < 10 || i % 10 === 0);
  const keep = new Set(list.map((e) => e.id));
  for (const r of rows) if (!keep.has(r.id)) ex.run('DELETE FROM doc_history WHERE id = ?', [r.id]);
}

export const listDocHistory = (ex: SqlExecutor, docId: string, limit = 30): DocHistoryEntry[] =>
  rowsOf(ex, docId).slice(0, limit).map(toEntry);
export const renameDocHistory = (ex: SqlExecutor, id: number, name: string | null): void =>
  void ex.run('UPDATE doc_history SET name = ? WHERE id = ?', [name, id]);
export const deleteDocHistory = (ex: SqlExecutor, id: number): void =>
  void ex.run('DELETE FROM doc_history WHERE id = ?', [id]);
export const deleteAllDocHistory = (ex: SqlExecutor, docId?: string): void => {
  if (docId === undefined) ex.exec('DELETE FROM doc_history');
  else ex.run('DELETE FROM doc_history WHERE doc_id = ?', [docId]);
};
