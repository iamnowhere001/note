/** 文档树结构操作与撤销（M68-01）：移动（含跨库）/ 拖拽排序 / 重命名 / 置顶；每次写入走同一 pending/同步通道。 */
import { DOC_LIMITS, uuidv7 } from '@note/core';
import { ensureDocPending, type LocalDoc } from '@note/sync';
import { updateDoc, type DocsWriteStore, type WriteCtx } from './localActions.ts';
import { canMoveDoc, depthOf, planMoveOrder, reorderPatches, subtreeHeight, type MovePatch, type MoveReject } from './tree.ts';

export const STRUCT_UNDO_TTL_MS = 6000;

export interface StructDocState {
  id: string;
  kbId: string;
  parentId: string | null;
  sortOrder: number;
  title: string;
  pinned: boolean;
}

export interface StructUndoEntry {
  label: 'move' | 'reorder' | 'rename' | 'pin';
  before: StructDocState[];
  at: number;
}

export type MoveOutcome = { ok: true; undo: StructUndoEntry } | { ok: false; reason: MoveReject };

function stateOf(d: LocalDoc): StructDocState {
  return { id: d.id, kbId: d.kbId, parentId: d.parentId, sortOrder: d.sortOrder, title: d.title, pinned: d.pinned };
}

function sameState(a: LocalDoc, b: StructDocState): boolean {
  return a.kbId === b.kbId && a.parentId === b.parentId && a.sortOrder === b.sortOrder && a.title === b.title && a.pinned === b.pinned;
}

function writeFields(
  store: DocsWriteStore,
  cur: LocalDoc,
  patch: Partial<Pick<LocalDoc, 'kbId' | 'parentId' | 'sortOrder' | 'title' | 'pinned'>>,
  now: number,
): LocalDoc {
  const next: LocalDoc = { ...cur, ...patch, updatedAt: now, dirty: true, localEditSeq: cur.localEditSeq + 1 };
  store.putDoc(next);
  ensureDocPending(store, next, now, uuidv7);
  return next;
}

/** 校验跨库/同库移动；返回拒绝原因或 null（可移动） */
export function precheckMove(store: DocsWriteStore, docId: string, targetKbId: string, parentId: string | null): MoveReject | null {
  const cur = store.getDoc(docId);
  if (!cur || cur.deletedAt !== null) return 'missing';
  const all = store.listDocs();
  const kb = store.getKb(targetKbId);
  if (!kb || kb.deletedAt !== null) return 'target-missing';
  if (targetKbId === cur.kbId) {
    const check = canMoveDoc(all, docId, parentId, targetKbId);
    return check.ok ? null : check.reason;
  }
  if (parentId === null) return null;
  if (parentId === docId) return 'self';
  const parent = all.find((d) => d.id === parentId);
  if (!parent || parent.deletedAt !== null) return 'target-missing';
  if (parent.kbId !== targetKbId) return 'cross-kb';
  if (ancestorsInclude(all, parent, docId)) return 'descendant';
  if (depthOf(all, parentId) + subtreeHeight(all, docId) > DOC_LIMITS.treeDepth) return 'depth';
  return null;
}

function ancestorsInclude(docs: readonly LocalDoc[], node: LocalDoc, id: string): boolean {
  let cur: LocalDoc | undefined = node;
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    if (cur.id === id) return true;
    seen.add(cur.id);
    cur = cur.parentId ? docs.find((d) => d.id === cur!.parentId) : undefined;
  }
  return false;
}

/** 移动文档到目标知识库的某父级第 index 位（父级末尾用 siblings 长度）；写回目标库排序 */
export function applyMove(
  store: DocsWriteStore,
  docId: string,
  target: { kbId: string; parentId: string | null; index: number },
  raw?: WriteCtx,
): MoveOutcome {
  const cur = store.getDoc(docId);
  if (!cur || cur.deletedAt !== null) return { ok: false, reason: 'missing' };
  const reason = precheckMove(store, docId, target.kbId, target.parentId);
  if (reason !== null) return { ok: false, reason };
  const now = raw?.now?.() ?? Date.now();
  const all = store.listDocs();
  // 同库移动：planMoveOrder 基于目标库兄弟；跨库：把文档自身先搬过去再按目标库兄弟算
  const patches = planMoveOrder(all, target.kbId, docId, target.parentId, target.index);
  const before: StructDocState[] = [stateOf(cur)];
  for (const p of patches) {
    if (p.id === docId) continue;
    const s = all.find((d) => d.id === p.id);
    if (s) before.push(stateOf(s));
  }
  const moved = writeFields(store, cur, { kbId: target.kbId, parentId: target.parentId, sortOrder: patches.find((p) => p.id === docId)?.sortOrder ?? cur.sortOrder }, now);
  for (const p of patches) {
    if (p.id === docId) continue;
    const s = store.getDoc(p.id);
    if (!s) continue;
    writeFields(store, s, { parentId: p.parentId, sortOrder: p.sortOrder }, now);
  }
  void moved;
  return { ok: true, undo: { label: 'move', before, at: now } };
}

/** 手动排序：按给定顺序重排某父级子文档（键盘前移/后移与拖拽共用） */
export function applyReorder(
  store: DocsWriteStore,
  kbId: string,
  parentId: string | null,
  orderedIds: readonly string[],
  raw?: WriteCtx,
): StructUndoEntry | null {
  const all = store.listDocs();
  const patches = reorderPatches(all, kbId, parentId, orderedIds);
  if (patches.length === 0) return null;
  const now = raw?.now?.() ?? Date.now();
  const before = patches
    .map((p) => all.find((d) => d.id === p.id))
    .filter((d): d is LocalDoc => d !== undefined)
    .map(stateOf);
  for (const p of patches) {
    const cur = store.getDoc(p.id);
    if (cur) writeFields(store, cur, { sortOrder: p.sortOrder }, now);
  }
  return { label: 'reorder', before, at: now };
}

/** 固化显示顺序：按排序补丁只写有差异的 sortOrder（不改父子关系，不单独提供撤销） */
export function applyOrderPatches(store: DocsWriteStore, patches: readonly MovePatch[], raw?: WriteCtx): void {
  if (patches.length === 0) return;
  const now = raw?.now?.() ?? Date.now();
  for (const p of patches) {
    const cur = store.getDoc(p.id);
    if (!cur || cur.sortOrder === p.sortOrder) continue;
    writeFields(store, cur, { sortOrder: p.sortOrder }, now);
  }
}

/** 重命名：返回撤销条目；未变化返回 null */
export function applyRename(store: DocsWriteStore, docId: string, title: string, raw?: WriteCtx): StructUndoEntry | null {
  const cur = store.getDoc(docId);
  if (!cur) return null;
  const trimmed = title.trim();
  if (trimmed === cur.title) return null;
  const before = [stateOf(cur)];
  updateDoc(store, docId, { title: trimmed }, raw);
  return { label: 'rename', before, at: raw?.now?.() ?? Date.now() };
}

/** 置顶切换 */
export function applyPin(store: DocsWriteStore, docId: string, pinned: boolean, raw?: WriteCtx): StructUndoEntry | null {
  const cur = store.getDoc(docId);
  if (!cur || cur.pinned === pinned) return null;
  const before = [stateOf(cur)];
  updateDoc(store, docId, { pinned }, raw);
  return { label: 'pin', before, at: raw?.now?.() ?? Date.now() };
}

/** 撤销一次结构操作：把 before 快照写回（只写有差异的字段），仍走 putDoc + pending */
export function revertStructUndo(store: DocsWriteStore, entry: StructUndoEntry, raw?: WriteCtx): number {
  const now = raw?.now?.() ?? Date.now();
  let count = 0;
  for (const b of entry.before) {
    const cur = store.getDoc(b.id);
    if (!cur || sameState(cur, b)) continue;
    writeFields(store, cur, { kbId: b.kbId, parentId: b.parentId, sortOrder: b.sortOrder, title: b.title, pinned: b.pinned }, now);
    count += 1;
  }
  return count;
}