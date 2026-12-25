/** 编辑态块定位纯函数（M88-03）：顶层块索引/边界/上方插入点、鼠标坐标命中、拖拽落点与块移动计划。 */

export interface BlockNodeLike {
  nodeSize: number;
  type?: { name: string };
}

export interface BlockDocLike {
  childCount: number;
  child(index: number): BlockNodeLike;
}

export interface BlockSpan {
  index: number;
  /** 顶层块起始位置（ProseMirror 文档坐标） */
  from: number;
  /** 顶层块结束位置（不含） */
  to: number;
  size: number;
  type: string;
}

export function blockSpans(doc: BlockDocLike): BlockSpan[] {
  const out: BlockSpan[] = [];
  let from = 0;
  for (let i = 0; i < doc.childCount; i += 1) {
    const node = doc.child(i);
    out.push({ index: i, from, to: from + node.nodeSize, size: node.nodeSize, type: node.type?.name ?? '' });
    from += node.nodeSize;
  }
  return out;
}

export function blockSpanAt(doc: BlockDocLike, index: number): BlockSpan | null {
  if (index < 0 || index >= doc.childCount) return null;
  let from = 0;
  for (let i = 0; i < index; i += 1) from += doc.child(i).nodeSize;
  const node = doc.child(index);
  return { index, from, to: from + node.nodeSize, size: node.nodeSize, type: node.type?.name ?? '' };
}

/** 文档位置 → 顶层块索引；落在块边界归前一块，空文档返回 -1 */
export function blockIndexAtPos(doc: BlockDocLike, pos: number): number {
  if (doc.childCount === 0) return -1;
  if (pos <= 0) return 0;
  let offset = 0;
  for (let i = 0; i < doc.childCount; i += 1) {
    offset += doc.child(i).nodeSize;
    if (pos <= offset) return i;
  }
  return doc.childCount - 1;
}

/** 上方插入点：目标块的起始位置（插入空段落即落在目标块上方） */
export function insertAbovePos(doc: BlockDocLike, index: number): number | null {
  const span = blockSpanAt(doc, index);
  return span ? span.from : null;
}

export interface BlockRect {
  top: number;
  bottom: number;
}

/** 纵坐标命中的块：块间隙/首尾空白取中心距离最近的块 */
export function blockIndexAtY(rects: readonly BlockRect[], y: number): number | null {
  if (rects.length === 0) return null;
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i]!;
    if (y >= r.top && y <= r.bottom) return i;
  }
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i]!;
    const dist = Math.abs(y - (r.top + r.bottom) / 2);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

/** 拖拽落点边界 0..n：按各块中线比较，返回应插入第几个块之前 */
export function dropBoundaryAtY(rects: readonly BlockRect[], y: number): number {
  let boundary = 0;
  for (const r of rects) {
    if (y > (r.top + r.bottom) / 2) boundary += 1;
  }
  return boundary;
}

/** 落点指示线纵坐标：块间中点或首尾边缘 */
export function dropLineY(rects: readonly BlockRect[], boundary: number): number | null {
  if (rects.length === 0) return null;
  if (boundary <= 0) return rects[0]!.top;
  if (boundary >= rects.length) return rects[rects.length - 1]!.bottom;
  return (rects[boundary - 1]!.bottom + rects[boundary]!.top) / 2;
}

export interface BlockMovePlan {
  deleteFrom: number;
  deleteTo: number;
  /** 删除源块后的插入位置（同一个 ProseMirror transaction 先删后插） */
  insertAt: number;
  resultIndex: number;
}

/** 移动顶层块的编辑计划：边界为原文档 0..n；落在自身前后为无变化返回 null */
export function planBlockMove(doc: BlockDocLike, from: number, boundary: number): BlockMovePlan | null {
  if (from < 0 || from >= doc.childCount || boundary < 0 || boundary > doc.childCount) return null;
  if (boundary === from || boundary === from + 1) return null;
  const span = blockSpanAt(doc, from);
  if (!span) return null;
  const resultIndex = boundary > from ? boundary - 1 : boundary;
  let insertAt = 0;
  let remaining = 0;
  for (let i = 0; i < doc.childCount; i += 1) {
    if (i === from) continue;
    if (remaining === resultIndex) break;
    insertAt += doc.child(i).nodeSize;
    remaining += 1;
  }
  return { deleteFrom: span.from, deleteTo: span.to, insertAt, resultIndex };
}
