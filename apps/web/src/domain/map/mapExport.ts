/**
 * 认知地图导出（M59-01）：把当前地形生成为一条可独立打开的 SVG 海报（纯函数，可单测）。
 * 颜色与字体由调用方从 `--map-*` 令牌读取后传入，不硬编码色值、不联网。
 */
import { shortMapName } from '../../design/mapCopy.ts';
import { buildContourField } from './contours.ts';
import { edgeGeometry } from './mapLayout.ts';
import { MAP_HEIGHT, MAP_WIDTH, type CognitiveMap, type MapEdge, type MapRegion } from './mapTypes.ts';

const HEADER_HEIGHT = 108;
const FOOTER_HEIGHT = 54;
const LABEL_FONT = 12.5;
const LABEL_HEIGHT = 22;
const LABEL_PAD_X = 9;

export interface MapPosterPalette {
  bg: string;
  bgDeep: string;
  line: string;
  lineStrong: string;
  node: string;
  nodeCore: string;
  nodeRing: string;
  edge: string;
  star: string;
  ink: string;
  inkSoft: string;
  hair: string;
  chipStrong: string;
  fontDisplay: string;
  fontSans: string;
}

export interface MapPosterText {
  title: string;
  subtitle: string;
  footer: string;
  date: string;
}

export interface MapPosterStyleReader {
  getPropertyValue(name: string): string;
}

/** 从 `:root` 计算样式读取地图令牌（导出文件里无法用 CSS 变量，只能取当前值内联） */
export function readMapPosterPalette(style: MapPosterStyleReader): MapPosterPalette {
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    bg: read('--map-bg'),
    bgDeep: read('--map-bg-deep'),
    line: read('--map-line'),
    lineStrong: read('--map-line-strong'),
    node: read('--map-node'),
    nodeCore: read('--map-node-core'),
    nodeRing: read('--map-node-ring'),
    edge: read('--map-edge'),
    star: read('--map-star'),
    ink: read('--map-ink'),
    inkSoft: read('--map-ink-soft'),
    hair: read('--map-hair'),
    chipStrong: read('--map-chip-strong'),
    fontDisplay: read('--font-display') || 'serif',
    fontSans: read('--font-sans') || 'sans-serif',
  };
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function num(value: number, digits = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toFixed(digits).replace(/\.?0+$/, '') || '0';
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** 估算一行文字的像素宽（CJK 按全角、拉丁按 0.6 倍字号），用于标签胶囊宽度 */
export function posterTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    const wide = code >= 0x2e80 || ch === '…';
    if (/\s/.test(ch)) width += fontSize * 0.32;
    else width += wide ? fontSize : fontSize * 0.6;
  }
  return width;
}

function posterEdge(edge: MapEdge, a: MapRegion, b: MapRegion, palette: MapPosterPalette, strong: boolean): string {
  const { d, lx, ly } = edgeGeometry(a, b);
  const lines = [
    `<path d="${d}" fill="none" stroke="${esc(strong ? palette.node : palette.edge)}" stroke-width="${strong ? 1.5 : 1}" stroke-linecap="round" opacity="${strong ? 1 : 0.72}"/>`,
  ];
  if (strong) {
    lines.push(`<circle cx="${num(lx)}" cy="${num(ly)}" r="2.4" fill="${esc(palette.node)}"/>`);
    lines.push(
      `<text x="${num(lx)}" y="${num(ly - 7)}" text-anchor="middle" fill="${esc(palette.ink)}" font-family="${esc(palette.fontSans)}" font-size="11" stroke="${esc(palette.bg)}" stroke-width="3" paint-order="stroke" stroke-linejoin="round">牵引 ${edge.percent}%</text>`,
    );
  }
  return lines.join('\n');
}

function posterNode(
  region: MapRegion,
  name: string,
  largest: boolean,
  palette: MapPosterPalette,
): string {
  const label = shortMapName(name, 10);
  const width = Math.ceil(posterTextWidth(label, LABEL_FONT) + LABEL_PAD_X * 2);
  const above = region.y > MAP_HEIGHT * 0.74;
  const pillX = region.x - width / 2;
  const pillY = above ? region.y - LABEL_HEIGHT - 14 : region.y + 15;
  const glowR = 22 + 30 * region.height;
  const tip = `${name}：${region.count} 条笔记，占 ${Math.round(region.share * 100)}%`;
  return [
    `<g>`,
    `<title>${esc(tip)}</title>`,
    `<circle cx="${num(region.x)}" cy="${num(region.y)}" r="${num(glowR)}" fill="url(#map-poster-glow)"/>`,
    `<circle cx="${num(region.x)}" cy="${num(region.y)}" r="${largest ? 10.5 : 8}" fill="none" stroke="${esc(palette.node)}" stroke-width="1" opacity="${largest ? 0.95 : 0.34}"/>`,
    `<circle cx="${num(region.x)}" cy="${num(region.y)}" r="${largest ? 5.4 : 4}" fill="${esc(palette.nodeCore)}"/>`,
    `<rect x="${num(pillX)}" y="${num(pillY)}" width="${width}" height="${LABEL_HEIGHT}" rx="${LABEL_HEIGHT / 2}" fill="${esc(palette.chipStrong)}" stroke="${esc(largest ? palette.nodeRing : palette.hair)}" stroke-width="1"/>`,
    `<text x="${num(region.x)}" y="${num(pillY + LABEL_HEIGHT / 2)}" text-anchor="middle" dominant-baseline="central" fill="${esc(largest ? palette.nodeCore : palette.ink)}" font-family="${esc(palette.fontSans)}" font-size="${LABEL_FONT}" font-weight="${largest ? 600 : 500}" letter-spacing="0.3">${esc(label)}</text>`,
    `</g>`,
  ].join('\n');
}

/** 生成独立 SVG 海报文本：页头标题与日期 + 等高线地形 + 牵引 + 节点 + 页脚说明 */
export function buildMapPosterSvg(
  map: CognitiveMap,
  names: ReadonlyMap<string, string>,
  palette: MapPosterPalette,
  text: MapPosterText,
): string {
  const width = MAP_WIDTH;
  const mapTop = HEADER_HEIGHT;
  const footerTop = mapTop + MAP_HEIGHT;
  const height = footerTop + FOOTER_HEIGHT;
  const field = buildContourField(
    map.regions.map((r) => ({ id: r.id, x: r.x, y: r.y, radius: r.radius, height: r.height })),
  );
  const byId = new Map(map.regions.map((r) => [r.id, r]));
  const nameOf = (region: MapRegion) => names.get(region.id) ?? region.name;
  const strongest = map.highlights.strongestEdge;
  const isStrong = (edge: MapEdge) =>
    strongest !== null && edge.a === strongest.a && edge.b === strongest.b && edge.percent === strongest.percent;

  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(text.title)}">`);
  out.push(`<title>${esc(text.title)}</title>`);
  out.push(`<defs>`);
  out.push(`<radialGradient id="map-poster-glow" cx="50%" cy="50%" r="50%">`);
  out.push(`<stop offset="0%" stop-color="${esc(palette.nodeCore)}" stop-opacity="0.85"/>`);
  out.push(`<stop offset="38%" stop-color="${esc(palette.node)}" stop-opacity="0.34"/>`);
  out.push(`<stop offset="100%" stop-color="${esc(palette.node)}" stop-opacity="0"/>`);
  out.push(`</radialGradient>`);
  out.push(`<radialGradient id="map-poster-vignette" cx="50%" cy="46%" r="76%">`);
  out.push(`<stop offset="0%" stop-color="${esc(palette.bgDeep)}" stop-opacity="0"/>`);
  out.push(`<stop offset="68%" stop-color="${esc(palette.bgDeep)}" stop-opacity="0.14"/>`);
  out.push(`<stop offset="100%" stop-color="${esc(palette.bgDeep)}" stop-opacity="0.82"/>`);
  out.push(`</radialGradient>`);
  out.push(`</defs>`);
  out.push(`<rect width="${width}" height="${height}" fill="${esc(palette.bgDeep)}"/>`);
  out.push(`<rect x="0" y="${mapTop}" width="${width}" height="${MAP_HEIGHT}" fill="${esc(palette.bg)}"/>`);

  out.push(`<text x="44" y="54" fill="${esc(palette.ink)}" font-family="${esc(palette.fontDisplay)}" font-size="28" font-weight="600" letter-spacing="2">${esc(text.title)}</text>`);
  out.push(`<text x="46" y="83" fill="${esc(palette.inkSoft)}" font-family="${esc(palette.fontSans)}" font-size="13" letter-spacing="0.4">${esc(text.subtitle)}</text>`);
  out.push(`<text x="${width - 44}" y="54" text-anchor="end" fill="${esc(palette.inkSoft)}" font-family="${esc(palette.fontSans)}" font-size="12">${esc(text.date)}</text>`);
  out.push(`<line x1="44" y1="97" x2="82" y2="97" stroke="${esc(palette.node)}" stroke-width="1.6" stroke-linecap="round"/>`);

  out.push(`<g transform="translate(0 ${mapTop})">`);
  out.push(`<rect width="${width}" height="${MAP_HEIGHT}" fill="url(#map-poster-vignette)"/>`);
  for (const level of field.levels) {
    out.push(
      `<path d="${level.d}" fill="none" stroke="${esc(level.major ? palette.lineStrong : palette.line)}" stroke-width="${level.major ? 1.15 : 0.8}" stroke-linecap="round"/>`,
    );
  }
  for (const star of field.stars) {
    out.push(`<circle cx="${num(star.x)}" cy="${num(star.y)}" r="${num(star.r, 2)}" fill="${esc(palette.star)}" opacity="${num(star.opacity, 2)}"/>`);
  }
  for (const edge of map.edges) {
    if (isStrong(edge)) continue;
    const a = byId.get(edge.a);
    const b = byId.get(edge.b);
    if (a && b) out.push(posterEdge(edge, a, b, palette, false));
  }
  if (strongest) {
    const a = byId.get(strongest.a);
    const b = byId.get(strongest.b);
    if (a && b) out.push(posterEdge(strongest, a, b, palette, true));
  }
  for (const region of map.regions) {
    out.push(posterNode(region, nameOf(region), region.id === map.highlights.largestId, palette));
  }
  out.push(`</g>`);

  out.push(`<line x1="44" y1="${footerTop + 1}" x2="${width - 44}" y2="${footerTop + 1}" stroke="${esc(palette.hair)}" stroke-width="1"/>`);
  out.push(`<text x="44" y="${footerTop + 33}" fill="${esc(palette.inkSoft)}" font-family="${esc(palette.fontSans)}" font-size="11.5" letter-spacing="0.3">${esc(text.footer)}</text>`);
  out.push(`</svg>`);
  return `${out.join('\n')}\n`;
}

export function mapPosterDateStamp(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
}

export function mapPosterFilename(now: number): string {
  return `note-map-${mapPosterDateStamp(now)}.svg`;
}
