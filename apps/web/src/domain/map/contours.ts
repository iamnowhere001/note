/**
 * 认知地图的等高线与星点（M43-01）：在 1000×620 的画布上，把每片高地当作一座高斯山丘叠加，
 * 再用确定性 value noise 让线条略有手绘起伏；全部是纯函数（同一组高地永远得到同一张图）。
 */
import { memoByNotes } from '../notes/derivedCache.ts';
import { MAP_HEIGHT, MAP_WIDTH } from './mapTypes.ts';

export interface ContourRegion {
  id: string;
  x: number;
  y: number;
  radius: number;
  height: number;
}

export interface ContourLevel {
  /** 相对峰值的高度比例（0–1） */
  fraction: number;
  /** 主等高线（稍亮） */
  major: boolean;
  /** SVG path：只包含 M/L 子路径 */
  d: string;
}

export interface MapStar {
  x: number;
  y: number;
  r: number;
  opacity: number;
}

export interface ContourField {
  levels: ContourLevel[];
  stars: MapStar[];
}

const GRID_X = 86;
const GRID_Y = 54;
const LEVEL_FRACTIONS = [0.18, 0.28, 0.38, 0.48, 0.58, 0.68, 0.78, 0.88];
const STAR_LIMIT = 240;

function hash2(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

/** 高度场：0.05 的底 + 每片高地的高斯山丘 + 两层轻微噪声 */
export function contourHeightAt(x: number, y: number, regions: readonly ContourRegion[], seed = 7): number {
  let h = 0.05;
  for (const region of regions) {
    const dx = (x - region.x) / region.radius;
    const dy = (y - region.y) / region.radius;
    const d2 = dx * dx + dy * dy;
    if (d2 > 9) continue;
    h += region.height * Math.exp(-d2 * 0.5);
  }
  h += 0.05 * (valueNoise(x * 0.011, y * 0.011, seed) - 0.5);
  h += 0.025 * (valueNoise(x * 0.027, y * 0.027, seed + 19) - 0.5);
  return h;
}

type Point = readonly [number, number];

function marchingSegments(
  values: Float32Array,
  cols: number,
  rows: number,
  level: number,
  dx: number,
  dy: number,
): Point[][] {
  const segments: Point[][] = [];
  for (let gy = 0; gy < rows - 1; gy += 1) {
    for (let gx = 0; gx < cols - 1; gx += 1) {
      const i = gy * cols + gx;
      const tl = values[i]!;
      const tr = values[i + 1]!;
      const bl = values[i + cols]!;
      const br = values[i + cols + 1]!;
      const above = (tl > level ? 8 : 0) | (tr > level ? 4 : 0) | (br > level ? 2 : 0) | (bl > level ? 1 : 0);
      if (above === 0 || above === 15) continue;
      const x0 = gx * dx;
      const y0 = gy * dy;
      const x1 = x0 + dx;
      const y1 = y0 + dy;
      const pts: Point[] = [];
      if (tl > level !== tr > level) pts.push([x0 + (dx * (level - tl)) / (tr - tl), y0]);
      if (tr > level !== br > level) pts.push([x1, y0 + (dy * (level - tr)) / (br - tr)]);
      if (bl > level !== br > level) pts.push([x0 + (dx * (level - bl)) / (br - bl), y1]);
      if (tl > level !== bl > level) pts.push([x0, y0 + (dy * (level - tl)) / (bl - tl)]);
      if (pts.length === 2) segments.push(pts);
      else if (pts.length === 4) {
        segments.push([pts[0]!, pts[1]!]);
        segments.push([pts[2]!, pts[3]!]);
      }
    }
  }
  return segments;
}

function segmentsToPath(segments: readonly Point[][]): string {
  let d = '';
  for (const seg of segments) {
    const a = seg[0]!;
    const b = seg[1]!;
    d += `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
  }
  return d;
}

/** 由高地列表生成等高线层与星点装饰；空高地返回空场 */
export function buildContourField(regions: readonly ContourRegion[], seed = 7): ContourField {
  if (regions.length === 0) return { levels: [], stars: [] };
  const cols = GRID_X;
  const rows = GRID_Y;
  const dx = MAP_WIDTH / (cols - 1);
  const dy = MAP_HEIGHT / (rows - 1);
  const values = new Float32Array(cols * rows);
  let max = 0;
  for (let gy = 0; gy < rows; gy += 1) {
    for (let gx = 0; gx < cols; gx += 1) {
      const h = contourHeightAt(gx * dx, gy * dy, regions, seed);
      values[gy * cols + gx] = h;
      if (h > max) max = h;
    }
  }
  const levels: ContourLevel[] = [];
  if (max > 0.12) {
    for (let i = 0; i < LEVEL_FRACTIONS.length; i += 1) {
      const fraction = LEVEL_FRACTIONS[i]!;
      const level = max * fraction;
      const segments = marchingSegments(values, cols, rows, level, dx, dy);
      if (segments.length === 0) continue;
      levels.push({ fraction, major: i % 2 === 1, d: segmentsToPath(segments) });
    }
  }
  const stars: MapStar[] = [];
  if (max > 0.12) {
    for (let gy = 1; gy < rows - 1 && stars.length < STAR_LIMIT; gy += 1) {
      for (let gx = 1; gx < cols - 1 && stars.length < STAR_LIMIT; gx += 1) {
        const hNorm = Math.min(1, values[gy * cols + gx]! / max);
        if (hNorm < 0.16) continue;
        const roll = hash2(gx, gy, seed + 41);
        const density = 0.015 + 0.26 * hNorm * hNorm;
        if (roll > density) continue;
        const jitterX = hash2(gx, gy, seed + 71);
        const jitterY = hash2(gx, gy, seed + 97);
        stars.push({
          x: Math.round((gx + jitterX - 0.5) * dx * 10) / 10,
          y: Math.round((gy + jitterY - 0.5) * dy * 10) / 10,
          r: Math.round((0.6 + hash2(gx, gy, seed + 113) * 1.1) * 100) / 100,
          opacity: Math.round((0.16 + 0.5 * hNorm) * 100) / 100,
        });
      }
    }
  }
  return { levels, stars };
}
/**
 * 按高地数组引用缓存等高线场（M184-01）：认知地图每次进入都会重挂 MapCanvas，高地数组来自建图缓存（同一引用），
 * 直接复用上次算好的等高线路径与星点，避免复开时重算 86×54 网格 × 8 层。
 */
export function cachedContourField(regions: readonly ContourRegion[], seed = 7): ContourField {
  if (seed !== 7) return buildContourField(regions, seed);
  return memoByNotes(regions, 'contour', () => buildContourField(regions, seed));
}
