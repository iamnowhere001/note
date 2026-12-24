/**
 * 文档域本地存储端口（M66-02 / ADR-0050）：与 NoteStore 分离的 DocsStore，避免把文档复杂度塞进既有接口。
 * 知识库 / 文档 / 文档待发 / 文档快照本地元数据（docs_snapshot_*）都由这里承载；
 * Web / 桌面端实现此端口，测试用 InMemoryStore。
 */
import type { DocHistoryEntry, DocIcon, DocPutPayload, DocSnapshot, KbPutPayload, KbSnapshot, MutationInput } from '@note/core';
export type { DocHistoryEntry } from '@note/core';

export interface LocalKb {
  id: string;
  title: string;
  description: string;
  icon: DocIcon | null;
  sortOrder: number;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  serverRev: number;
  dirty: boolean;
  localEditSeq: number;
  neverSynced: boolean;
}

export interface LocalDoc {
  id: string;
  kbId: string;
  parentId: string | null;
  title: string;
  content: string;
  icon: DocIcon | null;
  sortOrder: number;
  pinned: boolean;
  createdAt: number;
  clientCreatedAt: number;
  updatedAt: number;
  deletedAt: number | null;
  conflictOf: string | null;
  attachmentIds: string[];
  serverRev: number;
  dirty: boolean;
  localEditSeq: number;
  neverSynced: boolean;
}

/** 文档域待发 mutation（重试复用同一 mutationId）；delete 也带快照 payload 供 invalid 恢复/冲突参考 */
export interface DocPendingMutation {
  mutationId: string;
  entityType: 'kb' | 'doc';
  entityId: string;
  baseRev: number;
  editSeq: number;
  kind: 'put' | 'delete';
  payload: KbPutPayload | DocPutPayload;
  createdAt: number;
}

export interface DocsStore {
  getKb(id: string): LocalKb | null;
  listKbs(): LocalKb[];
  putKb(kb: LocalKb): void;
  deleteKb(id: string): void;
  listDirtyKbs(): LocalKb[];
  getDoc(id: string): LocalDoc | null;
  listDocs(): LocalDoc[];
  putDoc(doc: LocalDoc): void;
  deleteDoc(id: string): void;
  listDirtyDocs(): LocalDoc[];
  getDocPending(entityId: string): DocPendingMutation | null;
  putDocPending(p: DocPendingMutation): void;
  deleteDocPending(entityId: string): void;
  listDocPending(): DocPendingMutation[];
  getLocalMeta(key: string): string | null;
  putLocalMeta(key: string, value: string): void;
  /** 本机文档历史（M66-03，仅本机，不同步/不入导出）；可选 */
  recordDocHistory?(docId: string, title: string, content: string, savedAt: number, opts?: { forceNew?: boolean }): void;
  listDocHistory?(docId: string): DocHistoryEntry[];
  renameDocHistory?(id: number, name: string | null): void;
  deleteDocHistory?(id: number): void;
  /** 清空本地文档域数据（pull reset / minCursor 推进时重建）；可选 */
  resetDocsData?(): void;
}

export const DOCS_SNAPSHOT_DONE = 'docs_snapshot_done';
export const DOCS_SNAPSHOT_CURSOR = 'docs_snapshot_cursor';
export const DOCS_SNAPSHOT_KB_AFTER = 'docs_snapshot_kb_after';
export const DOCS_SNAPSHOT_DOCS_AFTER = 'docs_snapshot_docs_after';

export const RECOVERED_KB_TITLE = '已恢复的文档';

export function cloneKb(kb: LocalKb): LocalKb {
  return { ...kb };
}

export function cloneDoc(doc: LocalDoc): LocalDoc {
  return { ...doc, attachmentIds: [...doc.attachmentIds] };
}

export function cloneDocPending(p: DocPendingMutation): DocPendingMutation {
  const payload = 'attachmentIds' in p.payload ? { ...p.payload, attachmentIds: [...p.payload.attachmentIds] } : { ...p.payload };
  return { ...p, payload };
}

export function kbFromSnapshot(s: KbSnapshot): LocalKb {
  return {
    id: s.id,
    title: s.title,
    description: s.description,
    icon: s.icon as DocIcon | null,
    sortOrder: s.sortOrder,
    pinned: s.pinned,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    deletedAt: s.deletedAt,
    serverRev: s.rev,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
  };
}

export function docFromSnapshot(s: DocSnapshot): LocalDoc {
  return {
    id: s.id,
    kbId: s.kbId,
    parentId: s.parentId,
    title: s.title,
    content: s.content,
    icon: s.icon as DocIcon | null,
    sortOrder: s.sortOrder,
    pinned: s.pinned,
    createdAt: s.createdAt,
    clientCreatedAt: s.clientCreatedAt,
    updatedAt: s.updatedAt,
    deletedAt: s.deletedAt,
    conflictOf: s.conflictOf ?? null,
    attachmentIds: [...s.attachmentIds],
    serverRev: s.rev,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
  };
}

export function kbPayloadOf(kb: LocalKb): KbPutPayload {
  return {
    title: kb.title,
    description: kb.description,
    icon: kb.icon,
    sortOrder: kb.sortOrder,
    pinned: kb.pinned,
    createdAt: kb.createdAt,
    deletedAt: kb.deletedAt,
  };
}

export function docPayloadOf(doc: LocalDoc): DocPutPayload {
  return {
    kbId: doc.kbId,
    parentId: doc.parentId,
    title: doc.title,
    content: doc.content,
    icon: doc.icon,
    sortOrder: doc.sortOrder,
    pinned: doc.pinned,
    createdAt: doc.clientCreatedAt,
    deletedAt: doc.deletedAt,
    conflictOf: doc.conflictOf,
    attachmentIds: [...doc.attachmentIds],
  };
}

export function kbFromPayload(payload: KbPutPayload, id: string, baseRev: number, now: number): LocalKb {
  return {
    id,
    title: payload.title,
    description: payload.description,
    icon: payload.icon,
    sortOrder: payload.sortOrder,
    pinned: payload.pinned,
    createdAt: payload.createdAt,
    updatedAt: now,
    deletedAt: payload.deletedAt,
    serverRev: baseRev,
    dirty: false,
    localEditSeq: 0,
    neverSynced: baseRev === 0,
  };
}

export function docFromPayload(payload: DocPutPayload, id: string, baseRev: number, now: number): LocalDoc {
  return {
    id,
    kbId: payload.kbId,
    parentId: payload.parentId,
    title: payload.title,
    content: payload.content,
    icon: payload.icon,
    sortOrder: payload.sortOrder,
    pinned: payload.pinned,
    createdAt: payload.createdAt,
    clientCreatedAt: payload.createdAt,
    updatedAt: now,
    deletedAt: payload.deletedAt,
    conflictOf: payload.conflictOf,
    attachmentIds: [...payload.attachmentIds],
    serverRev: baseRev,
    dirty: false,
    localEditSeq: 0,
    neverSynced: baseRev === 0,
  };
}

/** 把本地 dirty 知识库封成待发；编辑序号与 baseRev 未变则复用同一 mutationId */
export function ensureKbPending(docs: DocsStore, kb: LocalKb, now: number, newId: () => string): DocPendingMutation {
  const existing = docs.getDocPending(kb.id);
  if (existing && existing.entityType === 'kb' && existing.kind === 'put' && existing.editSeq === kb.localEditSeq && existing.baseRev === kb.serverRev) {
    return existing;
  }
  const p: DocPendingMutation = {
    mutationId: newId(),
    entityType: 'kb',
    entityId: kb.id,
    baseRev: kb.serverRev,
    editSeq: kb.localEditSeq,
    kind: 'put',
    payload: kbPayloadOf(kb),
    createdAt: now,
  };
  docs.putDocPending(p);
  return p;
}

/** 把本地 dirty 文档封成待发；编辑序号与 baseRev 未变则复用同一 mutationId */
export function ensureDocPending(docs: DocsStore, doc: LocalDoc, now: number, newId: () => string): DocPendingMutation {
  const existing = docs.getDocPending(doc.id);
  if (existing && existing.entityType === 'doc' && existing.kind === 'put' && existing.editSeq === doc.localEditSeq && existing.baseRev === doc.serverRev) {
    return existing;
  }
  const p: DocPendingMutation = {
    mutationId: newId(),
    entityType: 'doc',
    entityId: doc.id,
    baseRev: doc.serverRev,
    editSeq: doc.localEditSeq,
    kind: 'put',
    payload: docPayloadOf(doc),
    createdAt: now,
  };
  docs.putDocPending(p);
  return p;
}

export function toDocMutation(p: DocPendingMutation): MutationInput {
  if (p.entityType === 'kb') {
    if (p.kind === 'delete') {
      return { mutationId: p.mutationId, type: 'kb.delete', kbId: p.entityId, baseRev: p.baseRev, editSeq: p.editSeq };
    }
    return {
      mutationId: p.mutationId,
      type: 'kb.put',
      kbId: p.entityId,
      baseRev: p.baseRev,
      editSeq: p.editSeq,
      payload: p.payload as KbPutPayload,
    };
  }
  if (p.kind === 'delete') {
    return { mutationId: p.mutationId, type: 'doc.delete', docId: p.entityId, baseRev: p.baseRev, editSeq: p.editSeq };
  }
  return {
    mutationId: p.mutationId,
    type: 'doc.put',
    docId: p.entityId,
    baseRev: p.baseRev,
    editSeq: p.editSeq,
    payload: p.payload as DocPutPayload,
  };
}