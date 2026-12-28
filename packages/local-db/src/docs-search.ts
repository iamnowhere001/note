/** 本地文档 FTS 搜索（ADR-0050）：docs_fts 召回 + 与暴力匹配一致的后过滤；只返回未删文档且所属知识库未删。 */
import {
  docSearchFields,
  matchesPostFilter,
  parseDocSearchQuery,
  planQuery,
  scoreDocFields,
} from '@note/core';
import type { LocalDoc } from '@note/sync';
import { getDoc, listDocs, listKbs } from './docs-repo.ts';
import type { SqlExecutor } from './types.ts';

export interface DocSearchHit {
  doc: LocalDoc;
  score: number;
}

function activeKbIds(exec: SqlExecutor): Set<string> {
  const ids = new Set<string>();
  for (const kb of listKbs(exec)) if (kb.deletedAt === null) ids.add(kb.id);
  return ids;
}

function ftsDocs(exec: SqlExecutor, match: string): LocalDoc[] {
  const rows = exec.all<{ id: string }>(
    `SELECT d.id AS id
     FROM docs_fts JOIN docs d ON d.rowid = docs_fts.rowid
     JOIN knowledge_bases k ON k.id = d.kb_id
     WHERE docs_fts MATCH ? AND d.deleted_at IS NULL AND k.deleted_at IS NULL`,
    [match],
  );
  const out: LocalDoc[] = [];
  for (const row of rows) {
    const doc = getDoc(exec, row.id);
    if (doc) out.push(doc);
  }
  return out;
}

export function searchDocsInDb(exec: SqlExecutor, query: string): DocSearchHit[] {
  const terms = parseDocSearchQuery(query);
  if (terms === null) return [];
  const plan = planQuery(terms.join(' '));
  const pool = plan.fts !== null ? ftsDocs(exec, plan.fts) : listDocs(exec);
  const kbs = activeKbIds(exec);
  const hits: DocSearchHit[] = [];
  for (const doc of pool) {
    if (doc.deletedAt !== null || !kbs.has(doc.kbId)) continue;
    const fields = docSearchFields(doc);
    if (!matchesPostFilter(fields, terms)) continue;
    hits.push({ doc, score: scoreDocFields(fields, terms) });
  }
  return hits.sort((a, b) => b.score - a.score || b.doc.updatedAt - a.doc.updatedAt || (a.doc.id < b.doc.id ? -1 : 1));
}
