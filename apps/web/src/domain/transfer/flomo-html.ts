/**
 * 无依赖的宽松 HTML 解析器（仅覆盖 flomo 导出所需的子集）：
 * 解析成轻量元素树，支持 void 标签、自闭合、注释、实体解码与 script/style 跳过。
 * 不依赖 DOM，便于在 Node 单测中直接验证解析器。
 */

export interface HtmlElement {
  type: 'element';
  tag: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
}

export interface HtmlText {
  type: 'text';
  text: string;
}

export type HtmlNode = HtmlElement | HtmlText;

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  middot: '·',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
  times: '×',
  divide: '÷',
  deg: '°',
  plusmn: '±',
  yen: '¥',
  euro: '€',
  pound: '£',
  cent: '¢',
  laquo: '«',
  raquo: '»',
  larr: '←',
  rarr: '→',
  uarr: '↑',
  darr: '↓',
  harr: '↔',
  hearts: '♥',
  star: '☆',
  check: '✓',
  zwnj: '',
  zwj: '',
  shy: '',
};

export function decodeEntities(input: string): string {
  if (!input.includes('&')) return input;
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (full, body: string) => {
    if (body.startsWith('#')) {
      const hex = body[1] === 'x' || body[1] === 'X';
      const cp = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
      if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return full;
      try {
        return String.fromCodePoint(cp);
      } catch {
        return full;
      }
    }
    const hit = NAMED_ENTITIES[body.toLowerCase()];
    return hit === undefined ? full : hit;
  });
}

function parseAttrs(html: string, start: number): { attrs: Record<string, string>; next: number; selfClosing: boolean } {
  const attrs: Record<string, string> = {};
  const len = html.length;
  let p = start;
  let selfClosing = false;
  while (p < len) {
    while (p < len && /\s/.test(html[p] ?? '')) p += 1;
    if (p >= len) break;
    const ch = html[p];
    if (ch === '>') {
      p += 1;
      break;
    }
    if (ch === '/') {
      if (html[p + 1] === '>') {
        selfClosing = true;
        p += 2;
        break;
      }
      p += 1;
      continue;
    }
    const nameStart = p;
    while (p < len && !/[\s=/>]/.test(html[p] ?? '')) p += 1;
    const attrName = html.slice(nameStart, p).toLowerCase();
    while (p < len && /\s/.test(html[p] ?? '')) p += 1;
    let value = '';
    if (html[p] === '=') {
      p += 1;
      while (p < len && /\s/.test(html[p] ?? '')) p += 1;
      const quote = html[p];
      if (quote === '"' || quote === "'") {
        p += 1;
        const valueStart = p;
        const end = html.indexOf(quote, p);
        value = html.slice(valueStart, end === -1 ? len : end);
        p = end === -1 ? len : end + 1;
      } else {
        const valueStart = p;
        while (p < len && !/[\s>]/.test(html[p] ?? '')) p += 1;
        value = html.slice(valueStart, p);
      }
    }
    if (attrName) attrs[attrName] = decodeEntities(value);
    else p += 1;
  }
  return { attrs, next: p, selfClosing };
}

/** 把 HTML 字符串解析成元素树；根节点为 `#root`，对未闭合/错配标签保持宽松 */
export function parseHtml(html: string): HtmlElement {
  const root: HtmlElement = { type: 'element', tag: '#root', attrs: {}, children: [] };
  const stack: HtmlElement[] = [root];
  const len = html.length;
  let i = 0;
  const top = (): HtmlElement => stack[stack.length - 1] ?? root;
  const pushText = (raw: string): void => {
    if (raw) top().children.push({ type: 'text', text: decodeEntities(raw) });
  };

  while (i < len) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      pushText(html.slice(i));
      break;
    }
    if (lt > i) pushText(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }
    if (html.startsWith('<!', lt) || html.startsWith('<?', lt)) {
      const end = html.indexOf('>', lt + 2);
      i = end === -1 ? len : end + 1;
      continue;
    }
    if (html[lt + 1] === '/') {
      const end = html.indexOf('>', lt + 2);
      const name = html.slice(lt + 2, end === -1 ? len : end).trim().toLowerCase();
      i = end === -1 ? len : end + 1;
      for (let s = stack.length - 1; s >= 1; s -= 1) {
        if (stack[s]?.tag === name) {
          stack.length = s;
          break;
        }
      }
      continue;
    }
    const open = /^<([a-zA-Z][a-zA-Z0-9:-]*)/.exec(html.slice(lt));
    if (!open) {
      pushText('<');
      i = lt + 1;
      continue;
    }
    const tag = (open[1] ?? '').toLowerCase();
    const parsed = parseAttrs(html, lt + open[0].length);
    const el: HtmlElement = { type: 'element', tag, attrs: parsed.attrs, children: [] };
    top().children.push(el);
    i = parsed.next;
    if (tag === 'script' || tag === 'style') {
      const close = new RegExp(`</${tag}\\s*>`, 'i').exec(html.slice(i));
      i = close ? i + close.index + close[0].length : len;
      continue;
    }
    if (!parsed.selfClosing && !VOID_TAGS.has(tag)) stack.push(el);
  }
  return root;
}

export function hasClass(el: HtmlElement, name: string): boolean {
  const cls = el.attrs.class;
  if (!cls) return false;
  return cls.split(/\s+/).includes(name);
}

export function findAll(root: HtmlElement, predicate: (el: HtmlElement) => boolean): HtmlElement[] {
  const out: HtmlElement[] = [];
  const walk = (el: HtmlElement): void => {
    for (const child of el.children) {
      if (child.type !== 'element') continue;
      if (predicate(child)) out.push(child);
      walk(child);
    }
  };
  walk(root);
  return out;
}

export function findFirst(root: HtmlElement, predicate: (el: HtmlElement) => boolean): HtmlElement | null {
  for (const child of root.children) {
    if (child.type !== 'element') continue;
    if (predicate(child)) return child;
    const nested = findFirst(child, predicate);
    if (nested) return nested;
  }
  return null;
}

/** 元素/文本节点的纯文本内容（保留原始空白，不做块级换行处理） */
export function textOf(node: HtmlNode): string {
  if (node.type === 'text') return node.text;
  return node.children.map(textOf).join('');
}
