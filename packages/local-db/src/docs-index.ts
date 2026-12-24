/** 文档 FTS 索引维护（M66-03）：rowid 与 docs.rowid 一一对应，复用卡片 bigram 分词。 */
import { buildSearchText } from '@note/core';
import type { LocalDoc } from '@note/sync';
import type { SqlExecutor } from './types.ts';

export function reindexDoc(exec: SqlExecutor, rowid: number, doc: LocalDoc): void {
  const plain = doc.content
    .replace(/^```[^\n]*$/gm, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>\n]{1,120}>/g, ' ')
    .replace(/^[ \t]*[>#*+-]+\s+/gm, '')
    .replace(/[*_~`#>|]/g, ' ');
  exec.run('DELETE FROM docs_fts WHERE rowid = ?', [rowid]);
  exec.run('INSERT INTO docs_fts(rowid, search_text) VALUES (?, ?)', [rowid, buildSearchText(`${doc.title}\n${plain}`)]);
}

export function removeDocIndex(exec: SqlExecutor, rowid: number): void {
  exec.run('DELETE FROM docs_fts WHERE rowid = ?', [rowid]);
}
