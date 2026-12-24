/** 文档树纯函数（M68-01 / 设计 §5.4）：归一化（孤儿挂根、环断开）、父链、移动校验与落点排序。 */
import { DOC_LIMITS } from '@note/core';
import type { LocalDoc } from '@note/sync';

export const ORDER_STEP = 1024;

export interface DocTreeNode {
  doc: LocalDoc;
  depth: number;
  children: DocTreeNode[];
}

export interface DocTreeResult {
  roots: DocTreeNode[];
  byId: Map<string, DocTreeNode>;
  /** 前序扁平列表（含 depth），树渲染与目录共用 */
  flat: DocTreeNode[];
  /** 被挂回根/环断开的文档 id（本机诊断，不改库） */
  orphans: string[];
}

export type MoveReject = 'missing' | 'target-missing' | 'cross-kb' | 'self' | 'descendant' | 'depth';
export type MoveCheck = { ok: true } | { ok: false; reason: MoveReject };
export type DropPosition = 'before' | 'after' | 'inside';

export interface MovePatch {
  id: string;
  parentId: string | null;
  sortOrder: number;
}

function cmpId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** 同级排序：sortOrder 升序，其次 id 稳定 */
export function compareSiblings(a: LocalDoc, b: LocalDoc): number {
  return a.sortOrder - b.sortOrder || cmpId(a.id, b.id);
}

/** 某父级下未删除的子文档（按 sortOrder 排序）；excludeId 用于移动自身时排除 */
export function siblingsOf(
  docs: readonly LocalDoc[],
  kbId: string,
  parentId: string | null,
  excludeId?: string,
): LocalDoc[] {
  return docs
    .filter((d) => d.kbId === kbId && d.deletedAt === null && d.parentId === parentId && d.id !== excludeId)
    .sort(compareSiblings);
}

/** 归一化文档树：父级缺失/已删/跨库挂回根；环按 (createdAt, id) 最小者断开并挂根 */
export function normalizeDocTree(docs: readonly LocalDoc[], kbId: string): DocTreeResult {
  const alive = docs.filter((d) => d.kbId === kbId && d.deletedAt === null);
  const aliveById = new Map(alive.map((d) => [d.id, d]));
  const orphans: string[] = [];
  const parentOf = new Map<string, string | null>();
  for (const d of alive) {
    if (d.parentId !== null && aliveById.has(d.parentId)) parentOf.set(d.id, d.parentId);
    else {
      parentOf.set(d.id, null);
      if (d.parentId !== null) orphans.push(d.id);
    }
  }
  // 环断开：沿父链走，遇环取环内 (createdAt, id) 最小节点挂根
  for (const d of alive) {
    const seen: string[] = [];
    const seenSet = new Set<string>();
    let cur: string | null = d.id;
    while (cur !== null && !seenSet.has(cur)) {
      seenSet.add(cur);
      seen.push(cur);
      cur = parentOf.get(cur) ?? null;
    }
    if (cur !== null) {
      const cycle = seen.slice(seen.indexOf(cur));
      cycle.sort((a, b) => {
        const da = aliveById.get(a)!;
        const db = aliveById.get(b)!;
        return da.createdAt - db.createdAt || cmpId(a, b);
      });
      const rootId = cycle[0]!;
      parentOf.set(rootId, null);
      if (!orphans.includes(rootId)) orphans.push(rootId);
    }
  }
  const childrenMap = new Map<string | null, LocalDoc[]>();
  for (const d of alive) {
    const pid = parentOf.get(d.id) ?? null;
    const list = childrenMap.get(pid) ?? [];
    list.push(d);
    childrenMap.set(pid, list);
  }
  for (const list of childrenMap.values()) list.sort(compareSiblings);
  const byId = new Map<string, DocTreeNode>();
  const flat: DocTreeNode[] = [];
  const build = (parentId: string | null, depth: number): DocTreeNode[] => {
    const list = childrenMap.get(parentId) ?? [];
    return list.map((doc) => {
      const node: DocTreeNode = { doc, depth, children: [] };
      byId.set(doc.id, node);
      flat.push(node);
      node.children = build(doc.id, depth + 1);
      return node;
    });
  };
  const roots = build(null, 1);
  return { roots, byId, flat, orphans };
}

/** 文档深度（根 = 1）；不存在返回 0 */
export function depthOf(docs: readonly LocalDoc[], docId: string): number {
  const byId = new Map(docs.map((d) => [d.id, d]));
  let depth = 0;
  let cur = byId.get(docId);
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    depth += 1;
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return depth;
}

/** 子树高度（仅自身 = 1） */
export function subtreeHeight(docs: readonly LocalDoc[], rootId: string): number {
  const children = new Map<string, string[]>();
  for (const d of docs) {
    if (d.deletedAt !== null || d.parentId === null) continue;
    const list = children.get(d.parentId) ?? [];
    list.push(d.id);
    children.set(d.parentId, list);
  }
  const walk = (id: string, seen: Set<string>): number => {
    if (seen.has(id)) return 0;
    seen.add(id);
    let max = 0;
    for (const c of children.get(id) ?? []) max = Math.max(max, walk(c, seen));
    return 1 + max;
  };
  return walk(rootId, new Set());
}

/** 祖先链：根 → 父（不含自身）；循环保护 */
export function ancestorsOf(docs: readonly LocalDoc[], docId: string): LocalDoc[] {
  const byId = new Map(docs.map((d) => [d.id, d]));
  const chain: LocalDoc[] = [];
  let cur = byId.get(docId);
  const seen = new Set<string>();
  while (cur && cur.parentId !== null && !seen.has(cur.id)) {
    seen.add(cur.id);
    const parent = byId.get(cur.parentId);
    if (!parent) break;
    chain.unshift(parent);
    cur = parent;
  }
  return chain;
}

/** 移动校验：同库未删、不落自身/后代、深度 ≤ 8（DOMAIN 纯函数，UI 以原因禁用落点） */
export function canMoveDoc(
  docs: readonly LocalDoc[],
  docId: string,
  targetParentId: string | null,
  kbId?: string,
): MoveCheck {
  const doc = docs.find((d) => d.id === docId);
  if (!doc || doc.deletedAt !== null) return { ok: false, reason: 'missing' };
  const homeKb = kbId ?? doc.kbId;
  if (doc.kbId !== homeKb) return { ok: false, reason: 'cross-kb' };
  if (targetParentId === null) return { ok: true };
  if (targetParentId === docId) return { ok: false, reason: 'self' };
  const target = docs.find((d) => d.id === targetParentId);
  if (!target || target.deletedAt !== null) return { ok: false, reason: 'target-missing' };
  if (target.kbId !== homeKb) return { ok: false, reason: 'cross-kb' };
  if (ancestorsOf(docs, target.id).some((a) => a.id === docId)) return { ok: false, reason: 'descendant' };
  if (depthOf(docs, target.id) + subtreeHeight(docs, docId) > DOC_LIMITS.treeDepth) {
    return { ok: false, reason: 'depth' };
  }
  return { ok: true };
}

/** 拖拽落点解析：before/after 落在目标同级，inside 落在目标子级末尾；非法返回 null */
export function resolveDrop(
  docs: readonly LocalDoc[],
  kbId: string,
  movedId: string,
  targetId: string | null,
  position: DropPosition,
): { parentId: string | null; index: number } | null {
  if (targetId === null) {
    if (!canMoveDoc(docs, movedId, null, kbId).ok) return null;
    return { parentId: null, index: siblingsOf(docs, kbId, null, movedId).length };
  }
  const target = docs.find((d) => d.id === targetId && d.kbId === kbId && d.deletedAt === null);
  if (!target) return null;
  if (position === 'inside') {
    if (!canMoveDoc(docs, movedId, target.id, kbId).ok) return null;
    return { parentId: target.id, index: siblingsOf(docs, kbId, target.id, movedId).length };
  }
  if (!canMoveDoc(docs, movedId, target.parentId, kbId).ok) return null;
  const sibs = siblingsOf(docs, kbId, target.parentId, movedId);
  const pos = sibs.findIndex((s) => s.id === target.id);
  if (pos < 0) return null;
  return { parentId: target.parentId, index: position === 'before' ? pos : pos + 1 };
}

/** 插入后计算 sortOrder 改动：优先取相邻中点；无空隙时对该父级局部重排（≤100 个兄弟） */
export function planMoveOrder(
  docs: readonly LocalDoc[],
  kbId: string,
  movedId: string,
  parentId: string | null,
  index: number,
): MovePatch[] {
  const siblings = siblingsOf(docs, kbId, parentId, movedId);
  if (siblings.length > 100) return [];
  const idx = Math.max(0, Math.min(index, siblings.length));
  const rebuild = (): MovePatch[] => {
    const patches: MovePatch[] = [];
    const ordered: Array<LocalDoc | null> = [...siblings.slice(0, idx), null, ...siblings.slice(idx)];
    ordered.forEach((s, i) => {
      const sortOrder = (i + 1) * ORDER_STEP;
      if (s === null) patches.push({ id: movedId, parentId, sortOrder });
      else if (s.sortOrder !== sortOrder) patches.push({ id: s.id, parentId: s.parentId, sortOrder });
    });
    return patches;
  };
  if (siblings.length === 0) return [{ id: movedId, parentId, sortOrder: ORDER_STEP }];
  if (idx === 0) {
    const next = siblings[0]!;
    const order = next.sortOrder - ORDER_STEP;
    return order >= 0 ? [{ id: movedId, parentId, sortOrder: order }] : rebuild();
  }
  if (idx === siblings.length) {
    const prev = siblings[siblings.length - 1]!;
    return [{ id: movedId, parentId, sortOrder: prev.sortOrder + ORDER_STEP }];
  }
  const prev = siblings[idx - 1]!;
  const next = siblings[idx]!;
  if (next.sortOrder - prev.sortOrder >= 2) {
    return [{ id: movedId, parentId, sortOrder: Math.floor((prev.sortOrder + next.sortOrder) / 2) }];
  }
  return rebuild();
}

/** 按给定顺序重排某父级子文档；返回需写回的 sortOrder 改动 */
export function reorderPatches(
  docs: readonly LocalDoc[],
  kbId: string,
  parentId: string | null,
  orderedIds: readonly string[],
): MovePatch[] {
  const siblings = siblingsOf(docs, kbId, parentId);
  const known = new Set(siblings.map((s) => s.id));
  if (orderedIds.length !== siblings.length || orderedIds.some((id) => !known.has(id))) return [];
  const patches: MovePatch[] = [];
  orderedIds.forEach((id, i) => {
    const s = siblings.find((x) => x.id === id)!;
    const sortOrder = (i + 1) * ORDER_STEP;
    if (s.sortOrder !== sortOrder) patches.push({ id, parentId, sortOrder });
  });
  return patches;
}