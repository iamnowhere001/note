/** ZIP 备份导入的文档段（ADR-0061）：按 id 还原知识库 / 文档树，标记 dirty 走正常同步推送。 */
import type { LocalDoc, LocalKb } from '@note/sync';
import type { DocsBundle } from './docs-bundle.ts';

export type DocsImportMode = 'replace' | 'merge';

export interface DocsImportStore {
  listKbs?: () => LocalKb[];
  listDocs?: () => LocalDoc[];
  resetDocsData?: () => void;
  putKb?: (kb: LocalKb) => void;
  putDoc?: (doc: LocalDoc) => void;
}

export interface DocsImportResult {
  knowledgeBases: number;
  docs: number;
  skipped: number;
}

/** 导入后按「新实体」重推：服务端已有相同内容会判 duplicate，缺失则创建，内容不同走冲突副本 */
export function freshKbForImport(kb: LocalKb): LocalKb {
  return { ...kb, serverRev: 0, dirty: true, localEditSeq: 0, neverSynced: true };
}

export function freshDocForImport(doc: LocalDoc): LocalDoc {
  return { ...doc, serverRev: 0, dirty: true, localEditSeq: 0, neverSynced: true };
}

export function applyDocsImport(
  store: DocsImportStore,
  bundle: DocsBundle | null | undefined,
  mode: DocsImportMode,
): DocsImportResult {
  if (!bundle) return { knowledgeBases: 0, docs: 0, skipped: 0 };
  const putKb = store.putKb;
  const putDoc = store.putDoc;
  if (typeof putKb !== 'function' || typeof putDoc !== 'function') {
    return { knowledgeBases: 0, docs: 0, skipped: bundle.kbs.length + bundle.docs.length };
  }
  if (mode === 'replace') {
    store.resetDocsData?.();
    const kbIds = new Set<string>();
    for (const kb of [...bundle.kbs].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))) {
      putKb.call(store, freshKbForImport(kb));
      kbIds.add(kb.id);
    }
    let docs = 0;
    for (const doc of bundle.docs) {
      if (!kbIds.has(doc.kbId)) continue;
      putDoc.call(store, freshDocForImport(doc));
      docs += 1;
    }
    return { knowledgeBases: kbIds.size, docs, skipped: 0 };
  }
  const kbIds = new Set((store.listKbs?.() ?? []).map((k) => k.id));
  let knowledgeBases = 0;
  let skipped = 0;
  for (const kb of bundle.kbs) {
    if (kbIds.has(kb.id)) {
      skipped += 1;
      continue;
    }
    putKb.call(store, freshKbForImport(kb));
    kbIds.add(kb.id);
    knowledgeBases += 1;
  }
  const docIds = new Set((store.listDocs?.() ?? []).map((d) => d.id));
  let docs = 0;
  for (const doc of bundle.docs) {
    if (docIds.has(doc.id) || !kbIds.has(doc.kbId)) {
      skipped += 1;
      continue;
    }
    const parentId = doc.parentId && docIds.has(doc.parentId) ? doc.parentId : null;
    putDoc.call(store, freshDocForImport({ ...doc, parentId }));
    docIds.add(doc.id);
    docs += 1;
  }
  return { knowledgeBases, docs, skipped };
}