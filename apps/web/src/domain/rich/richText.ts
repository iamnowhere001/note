/** 笔记正文的轻标记富文本：加粗 `**`、下划线 `__`、删除线 `~~`、列表行、`---` 分割线与 `@[摘要](note:id | doc:id)` 提及。
 *  解析、转义、纯文本提取与可见字数全部是纯函数；DOM 读写在外层 components/rich/richDom.ts。 */
import { graphemeLength } from '@note/core';

export type RichMark = 'bold' | 'underline' | 'strike';

export type InlineNode =
  | { kind: 'text'; text: string }
  | { kind: 'mark'; mark: RichMark; children: InlineNode[] }
  | { kind: 'mention'; id: string; label: string; target?: 'doc' };

export type RichBlock =
  | { kind: 'flow'; lines: InlineNode[][] }
  | { kind: 'list'; ordered: boolean; start: number; items: InlineNode[][] }
  | { kind: 'divider' };

const DELIMS: ReadonlyArray<readonly [string, RichMark]> = [
  ['**', 'bold'],
  ['__', 'underline'],
  ['~~', 'strike'],
];

const MENTION_RE = /^@\[([^\]\\]*)\]\((note|doc):([A-Za-z0-9_-]+)\)/;
const UL_LINE_RE = /^[-•]\s+(.*)$/;
const OL_LINE_RE = /^(\d{1,4})\.\s+(.*)$/;
const DIVIDER_LINE_RE = /^\s*-{3,}\s*$/;
const MAX_DEPTH = 6;

/** 从 from 开始找成对分隔符（跳过反斜杠转义）；找不到返回 -1 */
function findClosing(text: string, from: number, delim: string): number {
  let i = from;
  while (i <= text.length - delim.length) {
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text.startsWith(delim, i)) return i;
    i += 1;
  }
  return -1;
}

function mergeAdjacentText(nodes: InlineNode[]): InlineNode[] {
  const out: InlineNode[] = [];
  for (const node of nodes) {
    const last = out[out.length - 1];
    if (node.kind === 'text' && node.text.length > 0 && last && last.kind === 'text') {
      last.text += node.text;
    } else if (node.kind === 'text' && node.text.length === 0) {
      continue;
    } else {
      out.push(node.kind === 'text' ? { kind: 'text', text: node.text } : node);
    }
  }
  return out;
}

/** 解析一行内的行内标记（支持嵌套；空标记对与未闭合标记按字面/丢弃处理） */
export function parseInline(text: string, depth = 0): InlineNode[] {
  if (text.length === 0) return [];
  if (depth > MAX_DEPTH) return [{ kind: 'text', text }];
  const out: InlineNode[] = [];
  let buf = '';
  const flush = () => {
    if (buf.length > 0) {
      out.push({ kind: 'text', text: buf });
      buf = '';
    }
  };
  let i = 0;
  while (i < text.length) {
    const ch = text[i] as string;
    if (ch === '\\' && i + 1 < text.length) {
      buf += text[i + 1] as string;
      i += 2;
      continue;
    }
    if (ch === '@' && text[i + 1] === '[') {
      const m = MENTION_RE.exec(text.slice(i));
      if (m) {
        flush();
        const mention: InlineNode = { kind: 'mention', id: m[3] as string, label: m[1] ?? '' };
        if (m[2] === 'doc') mention.target = 'doc';
        out.push(mention);
        i += m[0].length;
        continue;
      }
    }
    let matched = false;
    for (const [delim, mark] of DELIMS) {
      if (ch !== delim[0] || text[i + 1] !== delim[1]) continue;
      const close = findClosing(text, i + 2, delim);
      if (close === -1) continue;
      flush();
      const inner = text.slice(i + 2, close);
      const children = inner.length > 0 ? parseInline(inner, depth + 1) : [];
      if (children.length > 0) out.push({ kind: 'mark', mark, children });
      i = close + 2;
      matched = true;
      break;
    }
    if (matched) continue;
    buf += ch;
    i += 1;
  }
  flush();
  return mergeAdjacentText(out);
}

/** 全文解析为块：连续普通行合成 flow，连续 `- ` / `1. ` 行合成列表，独占一行的 `---`（≥3 个 `-`）为分割线 */
export function parseRich(input: string): RichBlock[] {
  if (input.length === 0) return [];
  const lines = input.replace(/\r\n?/g, '\n').split('\n');
  const blocks: RichBlock[] = [];
  let flow: InlineNode[][] | null = null;
  let list: { ordered: boolean; start: number; items: InlineNode[][] } | null = null;
  const endFlow = () => {
    if (flow) {
      blocks.push({ kind: 'flow', lines: flow });
      flow = null;
    }
  };
  const endList = () => {
    if (list) {
      blocks.push({ kind: 'list', ordered: list.ordered, start: list.start, items: list.items });
      list = null;
    }
  };
  for (const line of lines) {
    if (DIVIDER_LINE_RE.test(line)) {
      endFlow();
      endList();
      blocks.push({ kind: 'divider' });
      continue;
    }
    const ol = OL_LINE_RE.exec(line);
    if (ol) {
      endFlow();
      const item = parseInline(ol[2] ?? '');
      if (list && list.ordered) list.items.push(item);
      else {
        endList();
        list = { ordered: true, start: Number(ol[1]), items: [item] };
      }
      continue;
    }
    const ul = UL_LINE_RE.exec(line);
    if (ul) {
      endFlow();
      const item = parseInline(ul[1] ?? '');
      if (list && !list.ordered) list.items.push(item);
      else {
        endList();
        list = { ordered: false, start: 1, items: [item] };
      }
      continue;
    }
    endList();
    if (!flow) flow = [];
    flow.push(parseInline(line));
  }
  endFlow();
  endList();
  return blocks;
}

function inlineToPlain(nodes: InlineNode[]): string {
  let out = '';
  for (const node of nodes) {
    if (node.kind === 'text') out += node.text;
    else if (node.kind === 'mention') out += node.target === 'doc' ? node.label : `@${node.label}`;
    else out += inlineToPlain(node.children);
  }
  return out;
}

/** 富文本标记 → 纯文本（用于摘要、搜索高亮、字数与复制；默认保留列表前缀） */
export function richToPlain(input: string, opts: { listMarkers?: boolean } = {}): string {
  const markers = opts.listMarkers !== false;
  const blocks = parseRich(input);
  const out: string[] = [];
  for (const block of blocks) {
    if (block.kind === 'flow') {
      for (const line of block.lines) out.push(inlineToPlain(line));
    } else if (block.kind === 'divider') {
      out.push('---');
    } else {
      block.items.forEach((item, idx) => {
        const prefix = markers ? (block.ordered ? `${block.start + idx}. ` : '- ') : '';
        out.push(prefix + inlineToPlain(item));
      });
    }
  }
  return out.join('\n');
}

/** 纯文本 → 可安全存为正文的标记文本（转义会被误认成标记的序列） */
export function escapeRichText(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] as string;
    const next = text[i + 1];
    if (ch === '\\') {
      out += '\\\\';
      continue;
    }
    if ((ch === '*' && next === '*') || (ch === '_' && next === '_') || (ch === '~' && next === '~')) {
      out += `\\${ch}${ch}`;
      i += 1;
      continue;
    }
    if (ch === '@' && next === '[') {
      out += '\\@';
      continue;
    }
    out += ch;
  }
  return out;
}

/** 生成 @提及 标记；标签内不允许出现方括号与反斜杠 */
export function mentionMarkup(id: string, label: string): string {
  return mentionMarkupFor('note', id, label);
}

/** 生成文档提及标记 `@[标题](doc:id)`（卡片里的文档回链；标签清洗同卡片提及） */
export function docMentionMarkup(id: string, label: string): string {
  return mentionMarkupFor('doc', id, label);
}

function mentionMarkupFor(target: 'note' | 'doc', id: string, label: string): string {
  const safe = label
    .replace(/[\\[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `@[${safe}](${target}:${id})`;
}

/** 笔记可见字数（按字素；不计标记符号、列表前缀与换行），与输入框计数/上限同口径 */
export function richVisibleLength(input: string): number {
  return graphemeLength(richToPlain(input, { listMarkers: false }).replace(/\n/g, ''));
}

export function isRichEmpty(input: string): boolean {
  return richToPlain(input, { listMarkers: false }).trim().length === 0;
}
