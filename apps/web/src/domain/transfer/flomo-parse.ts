/** flomo 导出 HTML → 卡片（时间、正文、标签、图片引用）；结构不匹配的条目跳过并记录原因。 */
import { graphemeLength, HARD_LENGTH_LIMIT } from '@note/core';
import { findAll, findFirst, hasClass, parseHtml, textOf, type HtmlElement, type HtmlNode } from './flomo-html.ts';

export interface FlomoImage {
  /** HTML 里的原始 src */
  src: string;
  /** ZIP 内解析到的归档路径；单文件 HTML / 远程 URL / 找不到时为空 */
  path: string | null;
}

export interface FlomoCard {
  /** 卡片原始创建时间（毫秒时间戳，按本地时区解释 flomo 的墙上时间） */
  createdAt: number;
  /** flomo 原始时间文本 */
  dateText: string;
  /** 纯文本正文，保留内联 #标签 */
  content: string;
  /** 卡片内图片（按出现顺序） */
  images: FlomoImage[];
}

export interface FlomoSkip {
  dateText: string;
  reason: string;
}

export interface FlomoHtmlResult {
  cards: FlomoCard[];
  skipped: FlomoSkip[];
  /** memo 内 img 标签总数（含跳过/重复卡片） */
  imageCount: number;
  containers: number;
}

const BLOCK_TAGS = new Set(['p', 'div', 'section', 'article', 'blockquote', 'table', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

function renderChildren(el: HtmlElement, inPre: boolean): string {
  return el.children.map((child) => renderNode(child, inPre)).join('');
}

function renderList(el: HtmlElement, inPre: boolean): string {
  const ordered = el.tag === 'ol';
  const lines: string[] = [];
  let index = 1;
  for (const child of el.children) {
    if (child.type === 'element' && child.tag === 'li') {
      const text = renderChildren(child, inPre).replace(/\s+/g, ' ').trim();
      if (text) lines.push(`${ordered ? `${index}.` : '-'} ${text}`);
      index += 1;
    } else {
      const stray = renderNode(child, inPre).trim();
      if (stray) lines.push(stray);
    }
  }
  return lines.length > 0 ? `\n${lines.join('\n')}\n` : '';
}

function renderNode(node: HtmlNode, inPre: boolean): string {
  if (node.type === 'text') return inPre ? node.text : node.text.replace(/[\t\r\n ]+/g, ' ');
  const el = node;
  const tag = el.tag;
  if (tag === 'br') return '\n';
  if (tag === 'img' || tag === 'script' || tag === 'style') return '';
  if (hasClass(el, 'tag')) {
    const raw = textOf(el).trim();
    if (!raw) return '';
    const label = raw.startsWith('#') ? raw : `#${raw}`;
    return ` ${label} `;
  }
  if (tag === 'a') {
    const inner = renderChildren(el, inPre).replace(/\s+/g, ' ').trim();
    const href = (el.attrs.href ?? '').trim();
    if (!inner) return href;
    if (!href || inner.startsWith('#') || inner === href) return inner;
    return `${inner} (${href})`;
  }
  if (tag === 'ul' || tag === 'ol') return renderList(el, inPre);
  if (tag === 'li') {
    const text = renderChildren(el, inPre).replace(/\s+/g, ' ').trim();
    return text ? `\n- ${text}\n` : '';
  }
  if (tag === 'pre') {
    const raw = textOf(el).replace(/^\n+|\n+$/g, '');
    return raw ? `\n${raw}\n` : '';
  }
  const inner = renderChildren(el, inPre);
  if (BLOCK_TAGS.has(tag)) {
    const body = inner.replace(/^\n+|\n+$/g, '');
    return body.trim() ? `\n${body}\n` : '';
  }
  return inner;
}

/** HTML 片段 → 纯文本（段落保留换行，标签补空格，图片与脚本忽略） */
export function htmlContentToText(root: HtmlElement): string {
  const raw = renderChildren(root, false);
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const DATE_RE = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

/** 解析 flomo 时间文本（YYYY-MM-DD HH:MM:SS，按本地时区）；非法返回 null */
export function parseFlomoDate(raw: string): number | null {
  const match = DATE_RE.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] === undefined ? 0 : Number(match[4]);
  const minute = match[5] === undefined ? 0 : Number(match[5]);
  const second = match[6] === undefined ? 0 : Number(match[6]);
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  const date = new Date(year, month - 1, day, hour, minute, second);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute ||
    date.getSeconds() !== second
  ) {
    return null;
  }
  return date.getTime();
}

/**
 * 解析单个 flomo 导出 HTML 文档。
 * `resolveImage` 可选：把卡片图片的 src 解析为归档内路径（ZIP 导入时传入）；缺省或返回 null 记为未解析。
 */
export function parseFlomoHtml(
  html: string,
  resolveImage?: (src: string) => string | null,
): FlomoHtmlResult {
  const root = parseHtml(html);
  const memos = findAll(root, (el) => el.tag === 'div' && hasClass(el, 'memo'));
  const cards: FlomoCard[] = [];
  const skipped: FlomoSkip[] = [];
  let imageCount = 0;

  for (const memo of memos) {
    const timeEl = findFirst(memo, (el) => hasClass(el, 'time'));
    const contentEl = findFirst(memo, (el) => hasClass(el, 'content'));
    const dateText = timeEl ? textOf(timeEl).replace(/\s+/g, ' ').trim() : '';
    const imgEls = findAll(memo, (el) => el.tag === 'img');
    imageCount += imgEls.length;
    if (!contentEl) {
      skipped.push({ dateText, reason: '找不到正文' });
      continue;
    }
    const createdAt = parseFlomoDate(dateText);
    if (createdAt === null) {
      skipped.push({ dateText, reason: '时间格式无法识别' });
      continue;
    }
    const content = htmlContentToText(contentEl);
    if (!content) {
      skipped.push({ dateText, reason: '内容为空' });
      continue;
    }
    if (graphemeLength(content) > HARD_LENGTH_LIMIT) {
      skipped.push({ dateText, reason: `超过 ${HARD_LENGTH_LIMIT} 字上限` });
      continue;
    }
    const images: FlomoImage[] = [];
    for (const img of imgEls) {
      const src = (img.attrs.src ?? img.attrs['data-src'] ?? '').trim();
      if (!src) continue;
      images.push({ src, path: resolveImage ? resolveImage(src) : null });
    }
    cards.push({ createdAt, dateText, content, images });
  }

  return { cards, skipped, imageCount, containers: memos.length };
}
