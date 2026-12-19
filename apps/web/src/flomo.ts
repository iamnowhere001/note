/**
 * flomo 导出包（HTML 或 ZIP）本地导入：解析 → 按「创建时间 + 内容哈希」去重 → 预览计划。
 * 只在客户端运行，不依赖 DOM / 第三方库；图片暂不导入，仅计入报告。
 */
import { parseFlomoHtml, type FlomoCard, type FlomoSkip } from './flomo-parse.ts';
import { readZipAsync } from './zip.ts';

export type { FlomoCard, FlomoSkip } from './flomo-parse.ts';
export { parseFlomoHtml, parseFlomoDate } from './flomo-parse.ts';

export interface FlomoParseResult {
  cards: FlomoCard[];
  skipped: FlomoSkip[];
  ignoredImages: number;
  htmlFiles: number;
}

export interface FlomoImportPreview {
  /** 去重后待写入的新卡片（按创建时间升序） */
  newCards: FlomoCard[];
  /** 成功解析出的卡片数（含重复） */
  parsedCount: number;
  /** 与本地已有卡片或同批重复而跳过的数量 */
  duplicateCount: number;
  skipped: FlomoSkip[];
  ignoredImages: number;
  htmlFiles: number;
}

function isZipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

const decoder = new TextDecoder();

/** 解析 flomo 导出包（HTML 文本、HTML 字节或 ZIP） */
export async function parseFlomoSource(data: string | Uint8Array): Promise<FlomoParseResult> {
  let htmlTexts: string[];
  if (typeof data === 'string') {
    htmlTexts = [data];
  } else if (isZipBytes(data)) {
    const files = await readZipAsync(data);
    htmlTexts = files
      .filter((f) => /\.html?$/i.test(f.path) && !/(^|\/)__MACOSX\//.test(f.path))
      .map((f) => decoder.decode(f.data));
    if (htmlTexts.length === 0) throw new Error('压缩包里找不到 HTML 文件');
  } else {
    htmlTexts = [decoder.decode(data)];
  }

  const cards: FlomoCard[] = [];
  const skipped: FlomoSkip[] = [];
  let ignoredImages = 0;
  let containers = 0;
  for (const html of htmlTexts) {
    const result = parseFlomoHtml(html);
    cards.push(...result.cards);
    skipped.push(...result.skipped);
    ignoredImages += result.ignoredImages;
    containers += result.containers;
  }
  if (containers === 0) throw new Error('这不是 flomo 导出的 HTML 文件（没有找到卡片）');
  return { cards, skipped, ignoredImages, htmlFiles: htmlTexts.length };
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
  const newCards: FlomoCard[] = [];
  let duplicateCount = 0;
  for (const card of sorted) {
    const key = flomoDedupeKey(card.createdAt, card.content);
    if (seen.has(key)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(key);
    newCards.push(card);
  }
  return {
    newCards,
    parsedCount: parsed.cards.length,
    duplicateCount,
    skipped: parsed.skipped,
    ignoredImages: parsed.ignoredImages,
    htmlFiles: parsed.htmlFiles,
  };
}
