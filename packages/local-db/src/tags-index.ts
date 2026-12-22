/** 本地派生索引：tags / note_tags / notes_fts（rowid 与 notes.rowid 一一对应）。 */
import { buildSearchText, uniqueTags } from '@note/core';
import type { SqlExecutor } from './types.ts';

function noteTagIds(exec: SqlExecutor, noteId: string): string[] {
  return exec.all<{ tag_id: string }>('SELECT tag_id FROM note_tags WHERE note_id = ?', [noteId]).map((r) => r.tag_id);
}

/** 只清理本次被移除的候选标签（按 tag_id 主键 + note_tags(tag_id) 索引探测），不再每写一张卡片全表扫描孤儿标签 */
function cleanupTags(exec: SqlExecutor, tagIds: readonly string[]): void {
  for (const id of tagIds) {
    exec.run('DELETE FROM tags WHERE id = ? AND NOT EXISTS (SELECT 1 FROM note_tags WHERE tag_id = ?)', [id, id]);
  }
}

/** 重写一张卡片的标签索引与 FTS 行（调用方负责事务）；fresh 表示这张卡片此前没有任何索引（批量导入） */
export function reindexNote(
  exec: SqlExecutor,
  rowid: number,
  noteId: string,
  content: string,
  fresh = false,
  knownTagNames?: Map<string, string>,
): void {
  if (!fresh) exec.run('DELETE FROM notes_fts WHERE rowid = ?', [rowid]);
  exec.run('INSERT INTO notes_fts(rowid, search_text) VALUES (?, ?)', [rowid, buildSearchText(content)]);

  const previous = fresh ? [] : noteTagIds(exec, noteId);
  if (!fresh) exec.run('DELETE FROM note_tags WHERE note_id = ?', [noteId]);
  const tags = uniqueTags(content);
  const nextKeys = new Set(tags.map((t) => t.key));
  tags.forEach((tag, position) => {
    // 批量导入时相同标签名只写一次：tag.name 不变时忽略写库，语义与每次 UPSERT 一致（最终 name 取最后一次出现的拼写）
    if (!knownTagNames || knownTagNames.get(tag.key) !== tag.name) {
      exec.run(
        `INSERT INTO tags(id, name, name_key) VALUES (?, ?, ?)
         ON CONFLICT(name_key) DO UPDATE SET name = excluded.name`,
        [tag.key, tag.name, tag.key],
      );
      knownTagNames?.set(tag.key, tag.name);
    }
    exec.run('INSERT OR IGNORE INTO note_tags(note_id, tag_id, position) VALUES (?, ?, ?)', [noteId, tag.key, position]);
  });
  const removed = previous.filter((id) => !nextKeys.has(id));
  if (removed.length > 0) cleanupTags(exec, removed);
}

/** 删除卡片的派生索引（调用方负责事务） */
export function removeNoteIndex(exec: SqlExecutor, rowid: number, noteId: string): void {
  exec.run('DELETE FROM notes_fts WHERE rowid = ?', [rowid]);
  const previous = noteTagIds(exec, noteId);
  exec.run('DELETE FROM note_tags WHERE note_id = ?', [noteId]);
  if (previous.length > 0) cleanupTags(exec, previous);
}

/** 列出当前所有标签（按 note_tags 引用计数倒序，供补全/重命名使用） */
export function listTags(exec: SqlExecutor): Array<{ key: string; name: string; count: number }> {
  return exec.all<{ key: string; name: string; count: number }>(
    `SELECT t.id AS key, t.name AS name, COUNT(nt.note_id) AS count
     FROM tags t LEFT JOIN note_tags nt ON nt.tag_id = t.id
     GROUP BY t.id, t.name
     ORDER BY count DESC, t.name ASC`,
  );
}
