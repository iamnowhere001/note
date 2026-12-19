/**
 * 合并原语（纯函数）：
 * - 行级三方合并 diff3：只有双方改动区域重叠且结果不同才失败；其余自动合并。
 * - 附件集合三方合并：远端 ∪ (本地 \ base)，并集优先；超过 9 张不自动合并。
 */

export type MergeResult = { ok: true; text: string } | { ok: false };

function splitLines(text: string): string[] {
  if (text.length === 0) return [];
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

interface Hunk {
  baseStart: number;
  baseEnd: number;
  lines: string[];
}

/** 基于 LCS 求出从 base 到 side 的替换区段 */
function hunksBetween(base: string[], side: string[]): Hunk[] {
  const n = base.length;
  const m = side.length;
  // dp[i][j] = base[i..] 与 side[j..] 的 LCS 长度
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    const row = dp[i] as Uint32Array;
    const next = dp[i + 1] as Uint32Array;
    for (let j = m - 1; j >= 0; j -= 1) {
      row[j] = base[i] === side[j] ? (next[j + 1] as number) + 1 : Math.max(next[j] as number, row[j + 1] as number);
    }
  }
  const pairs: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (base[i] === side[j]) {
      pairs.push([i, j]);
      i += 1;
      j += 1;
    } else if ((dp[i + 1] as Uint32Array)[j]! >= (dp[i] as Uint32Array)[j + 1]!) {
      i += 1;
    } else {
      j += 1;
    }
  }
  const hunks: Hunk[] = [];
  let bc = 0;
  let sc = 0;
  for (const [bi, si] of pairs) {
    if (bi > bc || si > sc) {
      hunks.push({ baseStart: bc, baseEnd: bi, lines: side.slice(sc, si) });
    }
    bc = bi + 1;
    sc = si + 1;
  }
  if (bc < n || sc < m) {
    hunks.push({ baseStart: bc, baseEnd: n, lines: side.slice(sc, m) });
  }
  return hunks;
}

function overlaps(a: Hunk, b: Hunk): boolean {
  const aInsert = a.baseStart === a.baseEnd;
  const bInsert = b.baseStart === b.baseEnd;
  if (aInsert && bInsert) return a.baseStart === b.baseStart;
  if (aInsert) return b.baseStart < a.baseStart && a.baseStart < b.baseEnd;
  if (bInsert) return a.baseStart < b.baseStart && b.baseStart < a.baseEnd;
  return a.baseStart < b.baseEnd && b.baseStart < a.baseEnd;
}

function renderRegion(base: string[], hunks: Hunk[], cs: number, ce: number): string[] {
  const out: string[] = [];
  let cur = cs;
  for (const h of hunks) {
    out.push(...base.slice(cur, h.baseStart));
    out.push(...h.lines);
    cur = h.baseEnd;
  }
  out.push(...base.slice(cur, ce));
  return out;
}

export function threeWayMerge(baseText: string, remoteText: string, localText: string): MergeResult {
  if (remoteText === localText) return { ok: true, text: remoteText };
  if (remoteText === baseText) return { ok: true, text: localText };
  if (localText === baseText) return { ok: true, text: remoteText };

  const base = splitLines(baseText);
  const remote = splitLines(remoteText);
  const local = splitLines(localText);
  const rh = hunksBetween(base, remote);
  const lh = hunksBetween(base, local);

  type Tagged = { side: 'r' | 'l'; hunk: Hunk };
  const all: Tagged[] = [
    ...rh.map((hunk) => ({ side: 'r' as const, hunk })),
    ...lh.map((hunk) => ({ side: 'l' as const, hunk })),
  ].sort((a, b) => a.hunk.baseStart - b.hunk.baseStart || a.hunk.baseEnd - b.hunk.baseEnd);

  const out: string[] = [];
  let baseCursor = 0;
  let k = 0;
  while (k < all.length) {
    const first = all[k] as Tagged;
    const cluster: Tagged[] = [first];
    let cs = first.hunk.baseStart;
    let ce = first.hunk.baseEnd;
    k += 1;
    while (k < all.length) {
      const next = all[k] as Tagged;
      const covers = overlaps({ baseStart: cs, baseEnd: ce, lines: [] }, next.hunk) ||
        // 插入点落在已扩展的编辑区内部
        (next.hunk.baseStart === next.hunk.baseEnd && cs < next.hunk.baseStart && next.hunk.baseStart < ce);
      if (!covers) break;
      cluster.push(next);
      cs = Math.min(cs, next.hunk.baseStart);
      ce = Math.max(ce, next.hunk.baseEnd);
      k += 1;
    }
    const clusterRemote = cluster.filter((t) => t.side === 'r').map((t) => t.hunk);
    const clusterLocal = cluster.filter((t) => t.side === 'l').map((t) => t.hunk);
    out.push(...base.slice(baseCursor, cs));
    if (clusterRemote.length > 0 && clusterLocal.length > 0) {
      const r = renderRegion(base, clusterRemote, cs, ce);
      const l = renderRegion(base, clusterLocal, cs, ce);
      if (r.join('') !== l.join('')) return { ok: false };
      out.push(...r);
    } else if (clusterRemote.length > 0) {
      out.push(...renderRegion(base, clusterRemote, cs, ce));
    } else {
      out.push(...renderRegion(base, clusterLocal, cs, ce));
    }
    baseCursor = ce;
  }
  out.push(...base.slice(baseCursor));
  return { ok: true, text: out.join('') };
}

// ---------------------------------------------------------------------------
// 附件集合三方合并
// ---------------------------------------------------------------------------

export const MAX_ATTACHMENTS = 9;

export type AttachmentMergeResult = { ok: true; ids: string[] } | { ok: false; reason: 'too_many' };

/**
 * 以附件 id 为单位：远端序列为骨架，本地新增（不在 base 也不在远端）按本地顺序追加；
 * 双方对「是否移除」有歧义时保留引用（并集优先）。超过 9 张返回失败，由调用方退回文本冲突路径。
 */
export function mergeAttachments(baseIds: string[], remoteIds: string[], localIds: string[]): AttachmentMergeResult {
  const base = new Set(baseIds);
  const out = [...remoteIds];
  const seen = new Set(out);
  for (const id of localIds) {
    if (!base.has(id) && !seen.has(id)) {
      out.push(id);
      seen.add(id);
    }
  }
  if (out.length > MAX_ATTACHMENTS) return { ok: false, reason: 'too_many' };
  return { ok: true, ids: out };
}
