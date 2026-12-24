/**
 * 回收站彻底删除（M68-01 / 设计 §5.4、§9）：
 * - 文档：从未上传过只删本地；已同步过登记 `doc.delete` 待发（幂等，服务端写 op=delete 广播）。
 * - 知识库：先给库内全部文档（含软删）登记 `doc.delete`，再登记 `kb.delete`（出站队列以 kb.delete 为栅栏）。
 */
import { uuidv7 } from '@note/core';
import { docPayloadOf, ensureKbPending, kbPayloadOf, type DocPendingMutation, type LocalDoc, type LocalKb } from '@note/sync';
import type { DocsWriteStore } from './localActions.ts';

export interface PurgeSummary {
  docs: number;
  kb: boolean;
}

function docDeletePending(doc: LocalDoc, now: number, newId: () => string): DocPendingMutation {
  return {
    mutationId: newId(),
    entityType: 'doc',
    entityId: doc.id,
    baseRev: doc.serverRev,
    editSeq: doc.localEditSeq,
    kind: 'delete',
    payload: docPayloadOf(doc),
    createdAt: now,
  };
}

function kbDeletePending(kb: LocalKb, now: number, newId: () => string): DocPendingMutation {
  return {
    mutationId: newId(),
    entityType: 'kb',
    entityId: kb.id,
    baseRev: kb.serverRev,
    editSeq: kb.localEditSeq,
    kind: 'delete',
    payload: kbPayloadOf(kb),
    createdAt: now,
  };
}

/** 彻底删除单篇文档：立即从本地移除，并（若已同步过）登记 doc.delete 待发 */
export function purgeDoc(store: DocsWriteStore, docId: string, raw?: { now?: () => number; newId?: () => string }): boolean {
  const doc = store.getDoc(docId);
  if (!doc) return false;
  const now = raw?.now?.() ?? Date.now();
  const newId = raw?.newId ?? uuidv7;
  store.deleteDoc(docId);
  if (doc.neverSynced || doc.serverRev === 0) {
    store.deleteDocPending(docId);
    return true;
  }
  store.putDocPending(docDeletePending(doc, now, newId));
  return true;
}

/** 彻底删除知识库：库内全部文档（含回收站中的）先登记 doc.delete，再登记 kb.delete 栅栏并删除本地行 */
export function purgeKb(store: DocsWriteStore, kbId: string, raw?: { now?: () => number; newId?: () => string }): PurgeSummary {
  const kb = store.getKb(kbId);
  if (!kb) return { docs: 0, kb: false };
  const now = raw?.now?.() ?? Date.now();
  const newId = raw?.newId ?? uuidv7;
  const docs = store.listDocs().filter((d) => d.kbId === kbId);
  for (const doc of docs) {
    store.deleteDoc(doc.id);
    if (doc.neverSynced || doc.serverRev === 0) store.deleteDocPending(doc.id);
    else store.putDocPending(docDeletePending(doc, now, newId));
  }
  store.deleteKb(kbId);
  if (kb.neverSynced || kb.serverRev === 0) {
    store.deleteDocPending(kbId);
  } else {
    store.putDocPending(kbDeletePending(kb, now, newId));
  }
  return { docs: docs.length, kb: true };
}

/** 清空回收站里的文档/知识库：批量彻底删除；返回处理计数 */
export function purgeTrashDocs(
  store: DocsWriteStore,
  raw?: { now?: () => number; newId?: () => string },
): { docs: number; kbs: number } {
  const now = raw?.now?.() ?? Date.now();
  const newId = raw?.newId ?? uuidv7;
  let docs = 0;
  let kbs = 0;
  const trashedKbs = store.listKbs().filter((k) => k.deletedAt !== null);
  for (const k of trashedKbs) {
    const res = purgeKb(store, k.id, { now: () => now, newId });
    docs += res.docs;
    if (res.kb) kbs += 1;
  }
  const remainingTrashedDocs = store
    .listDocs()
    .filter((d) => d.deletedAt !== null && (store.getKb(d.kbId)?.deletedAt ?? null) === null);
  for (const d of remainingTrashedDocs) {
    if (purgeDoc(store, d.id, { now: () => now, newId })) docs += 1;
  }
  return { docs, kbs };
}

/** 软删知识库后恢复（回收站）：未删文档随之恢复可见；文档自身在回收站中的仍独立待恢复 */
export function restoreKbSoft(store: DocsWriteStore, kbId: string, raw?: { now?: () => number; newId?: () => string }): LocalKb {
  const kb = store.getKb(kbId);
  if (!kb) throw new Error('知识库不存在');
  const now = raw?.now?.() ?? Date.now();
  const newId = raw?.newId ?? uuidv7;
  const next: LocalKb = { ...kb, deletedAt: null, updatedAt: now, dirty: true, localEditSeq: kb.localEditSeq + 1 };
  store.putKb(next);
  ensureKbPending(store, next, now, newId);
  return next;
}