/** 本地派生索引：tags / note_tags / notes_fts（rowid 与 notes.rowid 一一对应）。 */
import { buildSearchText, uniqueTags } from '@note/core';
import type { SqlExecutor } from './types.ts';

function cleanupOrphanTags(exec: SqlExecutor): void {
  exec.run('DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM note_tags)');
}

/** 重写一张卡片的标签索引与 FTS 行（调用方负责事务） */
export function reindexNote(exec: SqlExecutor, rowid: number, noteId: string, content: string): void {
  exec.run('DELETE FROM notes_fts WHERE rowid = ?', [rowid]);
  exec.run('INSERT INTO notes_fts(rowid, search_text) VALUES (?, ?)', [rowid, buildSearchText(content)]);

  exec.run('DELETE FROM note_tags WHERE note_id = ?', [noteId]);
  const tags = uniqueTags(content);
  tags.forEach((tag, position) => {
    exec.run(
      `INSERT INTO tags(id, name, name_key) VALUES (?, ?, ?)
       ON CONFLICT(name_key) DO UPDATE SET name = excluded.name`,
      [tag.key, tag.name, tag.key],
    );
    exec.run('INSERT OR IGNORE INTO note_tags(note_id, tag_id, position) VALUES (?, ?, ?)', [noteId, tag.key, position]);
  });
  cleanupOrphanTags(exec);
}

/** 删除卡片的派生索引（调用方负责事务） */
export function removeNoteIndex(exec: SqlExecutor, rowid: number, noteId: string): void {
  exec.run('DELETE FROM notes_fts WHERE rowid = ?', [rowid]);
  exec.run('DELETE FROM note_tags WHERE note_id = ?', [noteId]);
  cleanupOrphanTags(exec);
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
