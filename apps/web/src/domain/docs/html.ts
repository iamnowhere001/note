/** 容错 HTML 解析（M67-03）：自写词法/树构建，零 DOM 依赖、不执行脚本、不加载资源，带节点数上限。 */

export interface HtmlText {
  type: 'text';
  text: string;
}

export interface HtmlElement {
  type: 'element';
  tag: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
}

export type HtmlNode = HtmlText | HtmlElement;

export interface ParseHtmlResult {
  root: HtmlElement;
  nodeCount: number;
  /** 超过节点上限，树被截断 */
  overflow: boolean;
}

export const DEFAULT_MAX_HTML_NODES = 100_000;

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

const RAW_TEXT_TAGS = new Set(['script', 'style']);
/** 允许隐式自闭合的块标签（新开同名或遇到列表/表格边界时先弹出上一个） */
const AUTO_CLOSE_SAME = new Set(['p', 'li', 'dt', 'dd', 'tr', 'td', 'th', 'option']);

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: '\u00a0',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#39': "'",
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  copy: '©',
  reg: '®',
  trade: '™',
  times: '×',
  middot: '·',
  bull: '•',
  ensp: '\u2002',
  emsp: '\u2003',
  thinsp: '\u2009',
  zwj: '\u200d',
  zwnj: '\u200c',
};

/** 解码常见命名实体与数字实体；非法码点返回空串 */
export function decodeEntities(input: string): string {
  if (!input.includes('&')) return input;
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);?/g, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return '';
      try {
        return String.fromCodePoint(code);
      } catch {
        return '';
      }
    }
    const hit = NAMED_ENTITIES[body.toLowerCase()] ?? NAMED_ENTITIES[body];
    return hit ?? whole;
  });
}

function isSpace(ch: string | undefined): boolean {
  return ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r' || ch === '\f';
}

function isTagStart(ch: string | undefined): boolean {
  return ch !== undefined && ch !== '/' && ch !== '>' && !isSpace(ch);
}

/** 解析标签属性区（从 `<tag` 之后开始，停在 `>` 处），返回属性表与结束位置 */
function parseAttributes(html: string, start: number): { attrs: Record<string, string>; end: number; selfClosing: boolean } {
  const attrs: Record<string, string> = {};
  let i = start;
  while (i < html.length) {
    while (i < html.length && isSpace(html[i])) i += 1;
    const ch = html[i];
    if (ch === undefined) break;
    if (ch === '>') return { attrs, end: i + 1, selfClosing: false };
    if (ch === '/' && html[i + 1] === '>') return { attrs, end: i + 2, selfClosing: true };
    if (ch === '/') {
      i += 1;
      continue;
    }
    const nameStart = i;
    while (i < html.length && !isSpace(html[i]) && html[i] !== '=' && html[i] !== '>' && html[i] !== '/') i += 1;
    const name = html.slice(nameStart, i).toLowerCase();
    if (name.length === 0) {
      i += 1;
      continue;
    }
    while (i < html.length && isSpace(html[i])) i += 1;
    let value = '';
    if (html[i] === '=') {
      i += 1;
      while (i < html.length && isSpace(html[i])) i += 1;
      const quote = html[i];
      if (quote === '"' || quote === "'") {
        const close = html.indexOf(quote, i + 1);
        const end = close === -1 ? html.length : close;
        value = html.slice(i + 1, end);
        i = close === -1 ? html.length : close + 1;
      } else {
        const vStart = i;
        while (i < html.length && !isSpace(html[i]) && html[i] !== '>') i += 1;
        value = html.slice(vStart, i);
      }
    }
    if (!(name in attrs)) attrs[name] = decodeEntities(value);
  }
  return { attrs, end: html.length, selfClosing: false };
}

/** 容错解析：未闭合标签留在栈上自动归属父节点，错配结束标签向上弹栈到匹配项 */
export function parseHtml(html: string, maxNodes: number = DEFAULT_MAX_HTML_NODES): ParseHtmlResult {
  const root: HtmlElement = { type: 'element', tag: '#root', attrs: {}, children: [] };
  const stack: HtmlElement[] = [root];
  let nodeCount = 0;
  let overflow = false;
  let i = 0;

  const pushNode = (node: HtmlNode): void => {
    if (nodeCount >= maxNodes) {
      overflow = true;
      return;
    }
    nodeCount += 1;
    stack[stack.length - 1]?.children.push(node);
  };
  const pushText = (raw: string): void => {
    if (raw.length === 0 || overflow) return;
    const text = decodeEntities(raw);
    const parent = stack[stack.length - 1];
    if (!parent) return;
    const last = parent.children[parent.children.length - 1];
    if (last && last.type === 'text') last.text += text;
    else pushNode({ type: 'text', text });
  };

  while (i < html.length && !overflow) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      pushText(html.slice(i));
      break;
    }
    if (lt > i) pushText(html.slice(i, lt));
    i = lt;

    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      i = end === -1 ? html.length : end + 3;
      continue;
    }
    if (html[i + 1] === '!' || html[i + 1] === '?') {
      const end = html.indexOf('>', i + 2);
      i = end === -1 ? html.length : end + 1;
      continue;
    }
    if (html[i + 1] === '/') {
      const m = /^<\/\s*([a-zA-Z][a-zA-Z0-9:-]*)/.exec(html.slice(i, i + 64));
      const end = html.indexOf('>', i + 2);
      i = end === -1 ? html.length : end + 1;
      if (m?.[1]) {
        const tag = m[1].toLowerCase();
        for (let s = stack.length - 1; s >= 1; s -= 1) {
          if (stack[s]?.tag === tag) {
            stack.length = s;
            break;
          }
        }
      }
      continue;
    }
    if (!isTagStart(html[i + 1])) {
      pushText('<');
      i += 1;
      continue;
    }
    const nameMatch = /^[a-zA-Z][a-zA-Z0-9:-]*/.exec(html.slice(i + 1, i + 80));
    if (!nameMatch) {
      pushText('<');
      i += 1;
      continue;
    }
    const tag = nameMatch[0].toLowerCase();
    const attrStart = i + 1 + nameMatch[0].length;
    const { attrs, end, selfClosing } = parseAttributes(html, attrStart);
    i = end;
    if (AUTO_CLOSE_SAME.has(tag) && stack[stack.length - 1]?.tag === tag) stack.pop();
    const el: HtmlElement = { type: 'element', tag, attrs, children: [] };
    pushNode(el);
    if (VOID_TAGS.has(tag) || selfClosing) continue;
    if (RAW_TEXT_TAGS.has(tag)) {
      const closeRe = new RegExp(`</\\s*${tag}\\s*>`, 'i');
      const rest = html.slice(i);
      const m = closeRe.exec(rest);
      const rawEnd = m ? i + m.index : html.length;
      if (rawEnd > i) el.children.push({ type: 'text', text: html.slice(i, rawEnd) });
      i = m ? rawEnd + m[0].length : html.length;
      continue;
    }
    stack.push(el);
  }

  return { root, nodeCount, overflow };
}

/** 节点的纯文本内容（默认跳过 script/style 等原始文本标签） */
export function textContent(node: HtmlNode, skipRaw = true): string {
  if (node.type === 'text') return node.text;
  if (skipRaw && (node.tag === 'script' || node.tag === 'style' || node.tag === 'noscript' || node.tag === 'template')) return '';
  return node.children.map((child) => textContent(child, skipRaw)).join('');
}