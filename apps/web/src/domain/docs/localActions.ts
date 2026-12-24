/** 文档域本地写入动作（M66-03）：同步写内存镜像 + 同 tick 持久化 ops，离线可写、dirty 入队。 */
import { DOC_LIMITS, uuidv7, type DocIcon } from '@note/core';
import { ensureDocPending, ensureKbPending, type DocsStore, type LocalDoc, type LocalKb } from '@note/sync';

export interface DocsWriteStore extends DocsStore {
  recordDocHistory?(docId: string, title: string, content: string, savedAt: number, opts?: { forceNew?: boolean }): void;
}

export interface WriteCtx {
  now?: () => number;
  newId?: () => string;
  /** 强制历史快照不参与 60s 合并（恢复旧版本时保留当前版本） */
  forceHistory?: boolean;
}

interface Ctx {
  now: number;
  newId: () => string;
  forceHistory: boolean;
}

function resolveCtx(ctx?: WriteCtx): Ctx {
  return { now: ctx?.now?.() ?? Date.now(), newId: ctx?.newId ?? uuidv7, forceHistory: ctx?.forceHistory === true };
}

function writeKb(store: DocsWriteStore, kb: LocalKb, ctx: Ctx): LocalKb {
  store.putKb(kb);
  ensureKbPending(store, kb, ctx.now, ctx.newId);
  return kb;
}

function writeDoc(store: DocsWriteStore, doc: LocalDoc, ctx: Ctx, recordHistory = false): LocalDoc {
  store.putDoc(doc);
  if (recordHistory) {
    store.recordDocHistory?.(doc.id, doc.title, doc.content, ctx.now, ctx.forceHistory ? { forceNew: true } : undefined);
  }
  ensureDocPending(store, doc, ctx.now, ctx.newId);
  return doc;
}

function nextOrder(siblings: readonly { sortOrder: number }[]): number {
  return siblings.reduce((max, s) => Math.max(max, s.sortOrder), 0) + 1024;
}

export interface CreateKbInput {
  title: string;
  description?: string;
  icon?: DocIcon | null;
  sortOrder?: number;
}

export function createKb(store: DocsWriteStore, input: CreateKbInput, raw?: WriteCtx): LocalKb {
  const ctx = resolveCtx(raw);
  const title = input.title.trim();
  const description = input.description ?? '';
  if (title.length === 0 || title.length > DOC_LIMITS.kbTitle) throw new Error('知识库名称不合法');
  if (description.length > DOC_LIMITS.kbDescription) throw new Error('知识库描述过长');
  const kb: LocalKb = {
    id: ctx.newId(),
    title,
    description,
    icon: input.icon ?? null,
    sortOrder: input.sortOrder ?? nextOrder(store.listKbs()),
    pinned: false,
    createdAt: ctx.now,
    updatedAt: ctx.now,
    deletedAt: null,
    serverRev: 0,
    dirty: true,
    localEditSeq: 1,
    neverSynced: true,
  };
  return writeKb(store, kb, ctx);
}

export function updateKb(
  store: DocsWriteStore,
  kbId: string,
  patch: Partial<Pick<LocalKb, 'title' | 'description' | 'icon' | 'sortOrder' | 'pinned' | 'deletedAt'>>,
  raw?: WriteCtx,
): LocalKb {
  const cur = store.getKb(kbId);
  if (!cur) throw new Error('知识库不存在');
  const nextTitle = patch.title !== undefined ? patch.title.trim() : cur.title;
  if (nextTitle.length === 0 || nextTitle.length > DOC_LIMITS.kbTitle) throw new Error('知识库名称不合法');
  const nextDesc = patch.description ?? cur.description;
  if (nextDesc.length > DOC_LIMITS.kbDescription) throw new Error('知识库描述过长');
  const next: LocalKb = {
    ...cur,
    ...(patch.title !== undefined ? { title: nextTitle } : {}),
    ...(patch.description !== undefined ? { description: nextDesc } : {}),
    ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
    ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
    ...(patch.pinned !== undefined ? { pinned: patch.pinned } : {}),
    ...(patch.deletedAt !== undefined ? { deletedAt: patch.deletedAt } : {}),
  };
  if (
    next.title === cur.title &&
    next.description === cur.description &&
    next.icon === cur.icon &&
    next.sortOrder === cur.sortOrder &&
    next.pinned === cur.pinned &&
    next.deletedAt === cur.deletedAt
  ) return cur;
  const ctx = resolveCtx(raw);
  return writeKb(store, { ...next, updatedAt: ctx.now, dirty: true, localEditSeq: cur.localEditSeq + 1 }, ctx);
}

export function softDeleteKb(store: DocsWriteStore, kbId: string, raw?: WriteCtx): LocalKb {
  const ctx = resolveCtx(raw);
  return updateKb(store, kbId, { deletedAt: ctx.now }, { ...raw, now: () => ctx.now });
}

export function restoreKb(store: DocsWriteStore, kbId: string, raw?: WriteCtx): LocalKb {
  return updateKb(store, kbId, { deletedAt: null }, raw);
}

export interface CreateDocInput {
  kbId: string;
  parentId?: string | null;
  title?: string;
  content?: string;
  sortOrder?: number;
}

export function createDoc(store: DocsWriteStore, input: CreateDocInput, raw?: WriteCtx): LocalDoc {
  const kb = store.getKb(input.kbId);
  if (!kb || kb.deletedAt !== null) throw new Error('知识库不存在');
  const ctx = resolveCtx(raw);
  const title = (input.title ?? '').trim();
  const content = input.content ?? '';
  if (title.length > DOC_LIMITS.docTitle) throw new Error('文档标题过长');
  if (content.length > DOC_LIMITS.docContent) throw new Error('文档正文过长');
  const parentId = input.parentId ?? null;
  if (parentId !== null) {
    const parent = store.getDoc(parentId);
    if (!parent || parent.kbId !== kb.id || parent.deletedAt !== null) throw new Error('父文档不存在');
  }
  const siblings = store
    .listDocs()
    .filter((d) => d.kbId === kb.id && d.parentId === parentId && d.deletedAt === null);
  const doc: LocalDoc = {
    id: ctx.newId(),
    kbId: kb.id,
    parentId,
    title,
    content,
    icon: null,
    sortOrder: input.sortOrder ?? nextOrder(siblings),
    pinned: false,
    createdAt: ctx.now,
    clientCreatedAt: ctx.now,
    updatedAt: ctx.now,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 0,
    dirty: true,
    localEditSeq: 1,
    neverSynced: true,
  };
  store.putDoc(doc);
  if (title.length > 0 || content.length > 0) store.recordDocHistory?.(doc.id, doc.title, doc.content, ctx.now);
  ensureDocPending(store, doc, ctx.now, ctx.newId);
  return doc;
}

export type DocPatch = Partial<
  Pick<LocalDoc, 'title' | 'content' | 'icon' | 'sortOrder' | 'pinned' | 'parentId' | 'deletedAt' | 'attachmentIds'>
>;

export function updateDoc(store: DocsWriteStore, docId: string, patch: DocPatch, raw?: WriteCtx): LocalDoc {
  const cur = store.getDoc(docId);
  if (!cur) throw new Error('文档不存在');
  const title = patch.title !== undefined ? patch.title : cur.title;
  const content = patch.content !== undefined ? patch.content : cur.content;
  if (title.length > DOC_LIMITS.docTitle) throw new Error('文档标题过长');
  if (content.length > DOC_LIMITS.docContent) throw new Error('文档正文过长');
  const attachmentIds = patch.attachmentIds ?? cur.attachmentIds;
  if (attachmentIds.length > DOC_LIMITS.attachmentIds) throw new Error('附件数量超限');
  const next: LocalDoc = {
    ...cur,
    ...(patch.title !== undefined ? { title } : {}),
    ...(patch.content !== undefined ? { content } : {}),
    ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
    ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
    ...(patch.pinned !== undefined ? { pinned: patch.pinned } : {}),
    ...(patch.parentId !== undefined ? { parentId: patch.parentId } : {}),
    ...(patch.deletedAt !== undefined ? { deletedAt: patch.deletedAt } : {}),
    attachmentIds: [...attachmentIds],
  };
  const contentChanged = next.title !== cur.title || next.content !== cur.content;
  const changed =
    contentChanged ||
    next.icon !== cur.icon ||
    next.sortOrder !== cur.sortOrder ||
    next.pinned !== cur.pinned ||
    next.parentId !== cur.parentId ||
    next.deletedAt !== cur.deletedAt ||
    next.attachmentIds.length !== cur.attachmentIds.length ||
    next.attachmentIds.some((id, i) => id !== cur.attachmentIds[i]);
  if (!changed) return cur;
  const ctx = resolveCtx(raw);
  return writeDoc(store, { ...next, updatedAt: ctx.now, dirty: true, localEditSeq: cur.localEditSeq + 1 }, ctx, contentChanged);
}

/** 软删文档：仅本节点进回收站；直接子文档按原顺序上移到被删文档的原位置 */
export function softDeleteDoc(store: DocsWriteStore, docId: string, raw?: WriteCtx): LocalDoc {
  const cur = store.getDoc(docId);
  if (!cur) throw new Error('文档不存在');
  if (cur.deletedAt !== null) return cur;
  const ctx = resolveCtx(raw);
  const all = store.listDocs();
  const children = all
    .filter((d) => d.kbId === cur.kbId && d.parentId === cur.id && d.deletedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  const siblings = all
    .filter((d) => d.kbId === cur.kbId && d.parentId === cur.parentId && d.deletedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  const replaced: LocalDoc[] = [];
  for (const s of siblings) {
    if (s.id === cur.id) replaced.push(...children);
    else replaced.push(s);
  }
  const orderChanged = new Set<string>();
  replaced.forEach((d, i) => {
    const order = (i + 1) * 1024;
    if (d.parentId !== cur.parentId || d.sortOrder !== order) orderChanged.add(d.id);
  });
  let deleted: LocalDoc | null = null;
  const next: LocalDoc = { ...cur, deletedAt: ctx.now, updatedAt: ctx.now, dirty: true, localEditSeq: cur.localEditSeq + 1 };
  deleted = writeDoc(store, next, ctx);
  for (const d of replaced) {
    if (!orderChanged.has(d.id)) continue;
    const child = store.getDoc(d.id);
    if (!child) continue;
    writeDoc(
      store,
      { ...child, parentId: cur.parentId, sortOrder: (replaced.indexOf(d) + 1) * 1024, updatedAt: ctx.now, dirty: true, localEditSeq: child.localEditSeq + 1 },
      ctx,
    );
  }
  return deleted;
}

export function restoreDoc(store: DocsWriteStore, docId: string, raw?: WriteCtx): LocalDoc {
  const cur = store.getDoc(docId);
  if (!cur) throw new Error('文档不存在');
  if (cur.deletedAt === null) return cur;
  const ctx = resolveCtx(raw);
  const kb = store.getKb(cur.kbId);
  const parent = cur.parentId ? store.getDoc(cur.parentId) : null;
  const canRestoreParent = !!kb && kb.deletedAt === null && !!parent && parent.kbId === cur.kbId && parent.deletedAt === null;
  const siblings = store
    .listDocs()
    .filter((d) => d.kbId === cur.kbId && d.parentId === (canRestoreParent ? cur.parentId : null) && d.deletedAt === null);
  return writeDoc(
    store,
    {
      ...cur,
      parentId: canRestoreParent ? cur.parentId : null,
      sortOrder: nextOrder(siblings),
      deletedAt: null,
      updatedAt: ctx.now,
      dirty: true,
      localEditSeq: cur.localEditSeq + 1,
    },
    ctx,
  );
}

function depthOf(all: readonly LocalDoc[], docId: string): number {
  let depth = 1;
  let cur = all.find((d) => d.id === docId);
  const seen = new Set<string>();
  while (cur && cur.parentId !== null && !seen.has(cur.id)) {
    seen.add(cur.id);
    depth += 1;
    cur = all.find((d) => d.id === cur!.parentId);
  }
  return depth;
}

function subtreeHeight(all: readonly LocalDoc[], rootId: string): number {
  let max = 1;
  const walk = (id: string, d: number, seen: Set<string>) => {
    if (seen.has(id)) return;
    seen.add(id);
    max = Math.max(max, d);
    for (const c of all) if (c.parentId === id && c.deletedAt === null) walk(c.id, d + 1, seen);
  };
  walk(rootId, 1, new Set());
  return max;
}

/** 移动文档：校验同库、未删、不成环且树深 ≤ 8；落点排到新父级末尾 */
export function moveDoc(store: DocsWriteStore, docId: string, parentId: string | null, raw?: WriteCtx): LocalDoc {
  const cur = store.getDoc(docId);
  if (!cur) throw new Error('文档不存在');
  const all = store.listDocs();
  if (parentId !== null) {
    if (parentId === docId) throw new Error('不能移动到自身');
    const parent = all.find((d) => d.id === parentId);
    if (!parent || parent.kbId !== cur.kbId || parent.deletedAt !== null) throw new Error('目标父文档不存在');
    let p: LocalDoc | undefined = parent;
    const seen = new Set<string>();
    while (p && !seen.has(p.id)) {
      if (p.id === docId) throw new Error('不能移动到自己的后代');
      seen.add(p.id);
      p = p.parentId ? all.find((d) => d.id === p!.parentId) : undefined;
    }
    const newDepth = depthOf(all, parentId) + subtreeHeight(all, docId);
    if (newDepth > DOC_LIMITS.treeDepth) throw new Error('文档树超过最大深度');
  }
  if (cur.parentId === parentId) return cur;
  const siblings = all.filter((d) => d.kbId === cur.kbId && d.parentId === parentId && d.deletedAt === null && d.id !== docId);
  return updateDoc(store, docId, { parentId, sortOrder: nextOrder(siblings) }, raw);
}
