/** 认知地图的布局与高地牵引（M43-01）：确定性力导向布局 + 牵引边，全部本机计算。 */
import { MAP_HEIGHT, MAP_WIDTH, type MapEdge, type MapRegion, type RegionKind } from './mapTypes.ts';

export interface EdgeRegionInput {
  id: string;
  kind: RegionKind;
  tagKey: string | null;
  tagName: string | null;
  centroid: Float32Array;
  topTerms: string[];
}

export interface EdgeAnchor {
  id: string;
  x: number;
  y: number;
}

/** 牵引边的二次贝塞尔路径、中点（放百分比标签）与弯曲量；画布与导出共用 */
export function edgeGeometry(a: EdgeAnchor, b: EdgeAnchor): { d: string; lx: number; ly: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const sign = (a.id.length + b.id.length) % 2 === 0 ? 1 : -1;
  const bend = sign * Math.min(24, 8 + len * 0.055);
  const cx = (a.x + b.x) / 2 + (-dy / len) * bend;
  const cy = (a.y + b.y) / 2 + (dx / len) * bend;
  const lx = 0.25 * a.x + 0.5 * cx + 0.25 * b.x;
  const ly = 0.25 * a.y + 0.5 * cy + 0.25 * b.y;
  return { d: `M${a.x} ${a.y}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`, lx, ly };
}

export function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

/** FNV-1a 32 位：用于确定性布局抖动（零依赖、可复现） */
export function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function dotVec(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += (a[i] ?? 0) * (b[i] ?? 0);
  return sum;
}

export function sumVec(vecs: readonly Float32Array[]): Float32Array {
  const out = new Float32Array(vecs[0]?.length ?? 0);
  for (const vec of vecs) {
    for (let i = 0; i < out.length; i += 1) out[i] = (out[i] ?? 0) + (vec[i] ?? 0);
  }
  return out;
}

/** L2 归一化；全零向量原样返回 */
export function normalizeVec(vec: Float32Array): Float32Array {
  let norm = 0;
  for (let i = 0; i < vec.length; i += 1) norm += (vec[i] ?? 0) * (vec[i] ?? 0);
  norm = Math.sqrt(norm);
  if (norm <= 0) return vec;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i += 1) out[i] = (vec[i] ?? 0) / norm;
  return out;
}

/** 力导向布局：相关的高地互相牵引，其余互相排斥，整体收在视口安全边距内 */
export function layoutRegions(regions: MapRegion[], edges: readonly MapEdge[]): void {
  const n = regions.length;
  if (n === 0) return;
  if (n === 1) {
    regions[0]!.x = MAP_WIDTH / 2;
    regions[0]!.y = MAP_HEIGHT / 2 + 8;
    return;
  }
  const cx = MAP_WIDTH / 2;
  const cy = MAP_HEIGHT / 2;
  const pos = regions.map((r, i) => {
    const angle = i * 2.399963229728653 - Math.PI / 2;
    const ring = 105 + 165 * Math.sqrt(i / Math.max(1, n - 1));
    const jitter = (hashText(r.id) % 1000) / 1000 - 0.5;
    return {
      x: cx + Math.cos(angle) * ring + jitter * 26,
      y: cy + Math.sin(angle) * ring * 0.58,
    };
  });
  const indexById = new Map(regions.map((r, i) => [r.id, i]));
  const links = edges
    .map((e) => ({ a: indexById.get(e.a), b: indexById.get(e.b), w: e.weight }))
    .filter((l): l is { a: number; b: number; w: number } => l.a !== undefined && l.b !== undefined);
  const marginX = 105;
  const marginY = 92;
  const iterations = 260;
  for (let step = 0; step < iterations; step += 1) {
    const cooling = 1 - step / iterations;
    const fx = new Array<number>(n).fill(0);
    const fy = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        let dx = pos[i]!.x - pos[j]!.x;
        let dy = pos[i]!.y - pos[j]!.y;
        let d = Math.hypot(dx, dy);
        if (d < 1) {
          dx = 1;
          dy = (i - j) * 0.7;
          d = Math.hypot(dx, dy);
        }
        const repel = 135000 / (d * d);
        const ux = dx / d;
        const uy = dy / d;
        fx[i]! += ux * repel;
        fy[i]! += uy * repel;
        fx[j]! -= ux * repel;
        fy[j]! -= uy * repel;
      }
    }
    for (const link of links) {
      const pa = pos[link.a]!;
      const pb = pos[link.b]!;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const pull = (d - 190) * 0.045 * (0.45 + link.w) * cooling;
      const ux = dx / d;
      const uy = dy / d;
      fx[link.a]! += ux * pull;
      fy[link.a]! += uy * pull;
      fx[link.b]! -= ux * pull;
      fy[link.b]! -= uy * pull;
    }
    for (let i = 0; i < n; i += 1) {
      fx[i]! += (cx - pos[i]!.x) * 0.014;
      fy[i]! += (cy - pos[i]!.y) * 0.022;
      const p = pos[i]!;
      p.x = clamp(p.x + clamp(fx[i]!, -26, 26), marginX, MAP_WIDTH - marginX);
      p.y = clamp(p.y + clamp(fy[i]!, -22, 22), marginY, MAP_HEIGHT - marginY);
    }
  }
  regions.forEach((r, i) => {
    r.x = Math.round(pos[i]!.x);
    r.y = Math.round(pos[i]!.y);
  });
}

/** 高地之间的牵引边：共现标签 + 区域中心相似 + 共享线索词；每个高地至多两条 */
export function buildEdges(internals: readonly EdgeRegionInput[], coCounts: ReadonlyMap<string, number>): MapEdge[] {
  const candidates: MapEdge[] = [];
  for (let i = 0; i < internals.length; i += 1) {
    for (let j = i + 1; j < internals.length; j += 1) {
      const A = internals[i]!;
      const B = internals[j]!;
      const cos = clamp(dotVec(A.centroid, B.centroid), 0, 1);
      const co =
        A.kind === 'tag' && B.kind === 'tag' && A.tagKey && B.tagKey
          ? (coCounts.get([A.tagKey, B.tagKey].sort().join('|')) ?? 0)
          : 0;
      const sharedTerms = A.topTerms.filter((t) => B.topTerms.includes(t)).slice(0, 2);
      const weight = clamp(0.65 * cos + 0.25 * Math.min(1, co / 3) + 0.1 * Math.min(1, sharedTerms.length / 2), 0, 1);
      const strong = co > 0 || cos >= 0.16 || (sharedTerms.length > 0 && cos >= 0.1);
      if (!strong) continue;
      const sharedTags = co > 0 && A.tagName && B.tagName ? [A.tagName, B.tagName] : [];
      candidates.push({ a: A.id, b: B.id, weight, percent: Math.round(weight * 100), sharedTags, clues: sharedTerms });
    }
  }
  candidates.sort((a, b) => b.weight - a.weight || a.a.localeCompare(b.a) || a.b.localeCompare(b.b));
  const degree = new Map<string, number>();
  const kept: MapEdge[] = [];
  const maxEdges = Math.max(1, internals.length + 1);
  for (const edge of candidates) {
    if (kept.length >= maxEdges) break;
    if ((degree.get(edge.a) ?? 0) >= 2 || (degree.get(edge.b) ?? 0) >= 2) continue;
    kept.push(edge);
    degree.set(edge.a, (degree.get(edge.a) ?? 0) + 1);
    degree.set(edge.b, (degree.get(edge.b) ?? 0) + 1);
  }
  return kept;
}