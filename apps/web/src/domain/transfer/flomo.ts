/**
 * flomo 导出包（HTML 或 ZIP）本地导入：解析 → 按「创建时间 + 内容哈希」去重 → 预览计划。
 * 只在客户端运行，不依赖 DOM / 第三方库；ZIP 内能对应到的图片随卡片进入导入计划，其余计入未导入。
 */
import { MAX_ATTACHMENTS } from '@note/core';
import { parseFlomoHtml, type FlomoCard, type FlomoSkip } from './flomo-parse.ts';
import { readZipAsync, type ZipFile } from './zip.ts';

export type { FlomoCard, FlomoImage, FlomoSkip } from './flomo-parse.ts';
export { parseFlomoHtml, parseFlomoDate } from './flomo-parse.ts';

export interface FlomoParseResult {
  cards: FlomoCard[];
  skipped: FlomoSkip[];
  /** 归档内被解析到的图片字节（键为归一化归档路径） */
  imageFiles: Map<string, Uint8Array>;
  /** HTML 中 img 标签总数（含跳过/重复卡片） */
  imageCount: number;
  htmlFiles: number;
}

export interface FlomoImageAsset {
  path: string;
  bytes: Uint8Array;
}

export interface FlomoImportCard extends FlomoCard {
  /** 将随卡片写入的图片（至多 9 张，按卡片内出现顺序） */
  assets: FlomoImageAsset[];
}

export interface FlomoImportPreview {
  /** 去重后待写入的新卡片（按创建时间升序） */
  newCards: FlomoImportCard[];
  /** 成功解析出的卡片数（含重复） */
  parsedCount: number;
  /** 与本地已有卡片或同批重复而跳过的数量 */
  duplicateCount: number;
  skipped: FlomoSkip[];
  /** 未随本次导入的图片数（HTML 单文件、远程地址、重复卡片、超过 9 张或文件缺失） */
  ignoredImages: number;
  /** 将随新卡片导入的图片总数 */
  readyImages: number;
  /** HTML 中识别到的图片总数 */
  imageCount: number;
  htmlFiles: number;
}

function isZipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

const decoder = new TextDecoder();

function normalizeZipPath(raw: string): string {
  const parts: string[] = [];
  for (const seg of raw.normalize('NFC').replace(/\\/g, '/').split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      parts.pop();
      continue;
    }
    parts.push(seg);
  }
  return parts.join('/');
}

function safeDecodePath(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function isRemoteSrc(src: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(src) || /^data:/i.test(src);
}

interface ArchiveIndex {
  entries: Map<string, ZipFile>;
  lower: Map<string, string>;
  basenames: Map<string, string[]>;
}

function buildArchiveIndex(files: ZipFile[]): ArchiveIndex {
  const entries = new Map<string, ZipFile>();
  const lower = new Map<string, string>();
  const basenames = new Map<string, string[]>();
  for (const file of files) {
    if (file.path.endsWith('/') || /(^|\/)__MACOSX\//.test(file.path)) continue;
    const path = normalizeZipPath(file.path);
    if (!path) continue;
    entries.set(path, file);
    lower.set(path.toLowerCase(), path);
    const base = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
    const list = basenames.get(base);
    if (list) list.push(path);
    else basenames.set(base, [path]);
  }
  return { entries, lower, basenames };
}

function lookupArchive(index: ArchiveIndex, path: string): ZipFile | null {
  const normalized = normalizeZipPath(path);
  const exact = index.entries.get(normalized);
  if (exact) return exact;
  const lowerHit = index.lower.get(normalized.toLowerCase());
  return lowerHit ? (index.entries.get(lowerHit) ?? null) : null;
}

function makeImageResolver(index: ArchiveIndex, htmlPath: string): (src: string) => string | null {
  const normalizedHtml = normalizeZipPath(htmlPath);
  const dir = normalizedHtml.includes('/') ? normalizedHtml.slice(0, normalizedHtml.lastIndexOf('/')) : '';
  return (src: string): string | null => {
    const trimmed = src.trim();
    if (!trimmed || isRemoteSrc(trimmed)) return null;
    let clean = safeDecodePath(trimmed.split(/[?#]/)[0] ?? '').replace(/\\/g, '/');
    if (clean.startsWith('/')) clean = clean.slice(1);
    const candidates = dir ? [normalizeZipPath(`${dir}/${clean}`), normalizeZipPath(clean)] : [normalizeZipPath(clean)];
    for (const cand of candidates) {
      const hit = lookupArchive(index, cand);
      if (hit) return normalizeZipPath(hit.path);
    }
    // 退而求其次：唯一同名文件
    const base = (clean.slice(clean.lastIndexOf('/') + 1) ?? '').toLowerCase();
    const matches = base ? index.basenames.get(base) ?? [] : [];
    return matches.length === 1 ? (matches[0] ?? null) : null;
  };
}

/** 解析 flomo 导出包（HTML 文本、HTML 字节或 ZIP） */
export async function parseFlomoSource(data: string | Uint8Array): Promise<FlomoParseResult> {
  const cards: FlomoCard[] = [];
  const skipped: FlomoSkip[] = [];
  const imageFiles = new Map<string, Uint8Array>();
  let imageCount = 0;
  let containers = 0;
  let htmlFiles = 0;

  if (typeof data === 'string') {
    const result = parseFlomoHtml(data);
    cards.push(...result.cards);
    skipped.push(...result.skipped);
    imageCount += result.imageCount;
    containers += result.containers;
    htmlFiles = 1;
  } else if (isZipBytes(data)) {
    const files = await readZipAsync(data);
    const index = buildArchiveIndex(files);
    const htmlEntries = files.filter((f) => /\.html?$/i.test(f.path) && !/(^|\/)__MACOSX\//.test(f.path));
    for (const entry of htmlEntries) {
      const result = parseFlomoHtml(decoder.decode(entry.data), makeImageResolver(index, entry.path));
      cards.push(...result.cards);
      skipped.push(...result.skipped);
      imageCount += result.imageCount;
      containers += result.containers;
      for (const card of result.cards) {
        for (const img of card.images) {
          if (img.path === null || imageFiles.has(img.path)) continue;
          const hit = index.entries.get(img.path);
          if (hit) imageFiles.set(img.path, hit.data);
        }
      }
    }
    htmlFiles = htmlEntries.length;
    if (htmlFiles === 0) throw new Error('压缩包里找不到 HTML 文件');
  } else {
    const result = parseFlomoHtml(decoder.decode(data));
    cards.push(...result.cards);
    skipped.push(...result.skipped);
    imageCount += result.imageCount;
    containers += result.containers;
    htmlFiles = 1;
  }

  if (containers === 0) throw new Error('这不是 flomo 导出的 HTML 文件（没有找到卡片）');
  return { cards, skipped, imageFiles, imageCount, htmlFiles };
}

/** 内容哈希（64 位双 FNV 变体，纯函数、跨端确定） */
export function contentHash(content: string): string {
  const text = content.replace(/\r\n?/g, '\n').trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193);
    h2 = Math.imul(h2 ^ code, 0x85ebca6b) ^ (h2 >>> 13);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/** 去重键：创建时间 + 内容哈希（忽略换行风格与首尾空白） */
export function flomoDedupeKey(createdAt: number, content: string): string {
  return `${createdAt}|${contentHash(content)}`;
}

function assetsOf(card: FlomoCard, imageFiles: Map<string, Uint8Array>): FlomoImageAsset[] {
  const assets: FlomoImageAsset[] = [];
  const seen = new Set<string>();
  for (const img of card.images) {
    if (img.path === null || seen.has(img.path)) continue;
    const bytes = imageFiles.get(img.path);
    if (!bytes) continue;
    if (assets.length >= MAX_ATTACHMENTS) break;
    seen.add(img.path);
    assets.push({ path: img.path, bytes });
  }
  return assets;
}

/** 与本地已有卡片（含回收站）和同批卡片去重，生成导入预览计划 */
export function planFlomoImport(
  parsed: FlomoParseResult,
  existing: Array<{ createdAt: number; content: string }>,
): FlomoImportPreview {
  const seen = new Set<string>();
  for (const note of existing) seen.add(flomoDedupeKey(note.createdAt, note.content));

  const sorted = [...parsed.cards].sort(
    (a, b) => a.createdAt - b.createdAt || (a.content < b.content ? -1 : a.content > b.content ? 1 : 0),
  );
  const newCards: FlomoImportCard[] = [];
  let duplicateCount = 0;
  for (const card of sorted) {
    const key = flomoDedupeKey(card.createdAt, card.content);
    if (seen.has(key)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(key);
    newCards.push({ ...card, assets: assetsOf(card, parsed.imageFiles) });
  }
  const readyImages = newCards.reduce((sum, c) => sum + c.assets.length, 0);
  return {
    newCards,
    parsedCount: parsed.cards.length,
    duplicateCount,
    skipped: parsed.skipped,
    ignoredImages: Math.max(0, parsed.imageCount - readyImages),
    readyImages,
    imageCount: parsed.imageCount,
    htmlFiles: parsed.htmlFiles,
  };
}
