/**
 * 标签解析：纯函数，无 IO。
 * 规则（v3.0 §3.3）：`#` 位于开头或空白/开括号/标点之后；主体为字母、数字、组合标记、符号与不用于断句的标点
 * （如 `%`、`·`、`：`、`.`），成对的全角括号 `（…）`、`《…》`、`〈…〉` 也属于主体
 * （如 `#课程（年度日更）`、`#课程（《精英日课6》福利专享）`，未闭合、落单或交叉的括号结束标签）；
 * 遇到空白、ASCII 括号、引号或句读标点结束；最多 4 层、32 字（按码点）；
 * URL 片段不算标签；重复标签按 nameKey 去重（NFKC + 小写）。
 */

export interface TagRef {
  /** 不含 `#` 的原始写法 */
  name: string;
  /** NFKC + 小写，用于去重与匹配 */
  key: string;
  /** `#` 在原文中的 UTF-16 起始下标 */
  start: number;
  /** 标签结束后的 UTF-16 下标（不含） */
  end: number;
  /** 原文片段，含 `#` */
  text: string;
}

const MAX_LEVELS = 4;
const MAX_CHARS = 32;

/** 标签主体中不允许出现的字符：空白、控制字符、`#`、括号、引号与句读标点（其余符号如 `%` `·` `：` 均可留在标签内；成对全角括号由 scanTagBody 按配对规则单独处理） */
const TAG_STOP = /[\s\p{Cc}#()[\]{}<>（）【】｛｝「」『』"'“”‘’＂＇,，。；;！!？?、…—]/u;
/** 可作为标签主体一部分的成对括号：须严格嵌套闭合，未闭合 / 落单 / 交叉则结束标签 */
const PAIR_OPEN: Record<string, string> = { '（': '）', '《': '》', '〈': '〉' };
const PAIR_CLOSE = new Map<string, string>(Object.entries(PAIR_OPEN).map(([open, close]) => [close, open]));
/** 标签末尾会被去掉的分隔符（不构成层/装饰） */
const TRIM_TAIL = /[/\-.:：·・]+$/u;
/** 匹配 token 末尾出现的完整 URL（允许 URL 前紧跟中文等非 scheme 字符，如“看https://x.com/#a”） */
const URL_PREFIX = /(?:^|[^a-z0-9+.-])[a-z][a-z0-9+.-]*:\/\/[^\s]*$/i;
/** `#` 之前允许出现的字符：空白、开括号、常见中英标点（不含 `/`、`#`） */
const ALLOWED_BEFORE = /[\s(\[（【「『《〈{，,。.；;：:、！!？?"'“‘]/;

/** 字符是否可留在标签主体中（传入单个码点） */
export function isTagChar(ch: string): boolean {
  return ch.length > 0 && !TAG_STOP.test(ch);
}

export function tagNameKey(name: string): string {
  return name.normalize('NFKC').toLowerCase();
}

/** `#` 之前是否允许开始一个标签（行首、空白、开括号或常见标点） */
export function isTagBoundary(prevChar: string): boolean {
  return prevChar === '' || ALLOWED_BEFORE.test(prevChar);
}

/** 标签名（不含 `#`）是否合法：1–4 层、每层非空、≤ 32 码点、只含允许字符（成对括号须严格嵌套闭合） */
export function isValidTagName(name: string): boolean {
  if (name.length === 0 || TRIM_TAIL.test(name)) return false;
  const levels = name.split('/');
  if (levels.length > MAX_LEVELS) return false;
  if (!levels.every((l) => l.length > 0)) return false;
  if (!hasValidTagChars(name)) return false;
  return codePointLength(name) <= MAX_CHARS;
}

function hasValidTagChars(name: string): boolean {
  const stack: string[] = [];
  for (const ch of name) {
    if (PAIR_OPEN[ch]) stack.push(ch);
    else if (PAIR_CLOSE.has(ch)) {
      if (stack.pop() !== PAIR_CLOSE.get(ch)) return false;
    } else if (!isTagChar(ch)) return false;
  }
  return stack.length === 0;
}

/** 从 start 开始扫描标签主体，返回结束下标；成对括号须严格嵌套，未闭合 / 落单 / 交叉的括号及其后内容不计入标签 */
function scanTagBody(content: string, start: number): number {
  let j = start;
  const stack: string[] = [];
  let openAt = -1;
  while (j < content.length) {
    const ch = descent(content, j);
    if (PAIR_OPEN[ch]) {
      if (stack.length === 0) openAt = j;
      stack.push(ch);
      j += ch.length;
      continue;
    }
    if (PAIR_CLOSE.has(ch)) {
      if (stack.length === 0 || stack[stack.length - 1] !== PAIR_CLOSE.get(ch)) break;
      stack.pop();
      if (stack.length === 0) openAt = -1;
      j += ch.length;
      continue;
    }
    if (!isTagChar(ch)) break;
    j += ch.length;
  }
  return stack.length > 0 && openAt >= 0 ? openAt : j;
}

function codePointLength(s: string): number {
  return Array.from(s).length;
}

export function parseTags(content: string): TagRef[] {
  const tags: TagRef[] = [];
  let i = 0;
  while (i < content.length) {
    if (content[i] !== '#') {
      i += 1;
      continue;
    }
    const prev = i === 0 ? '' : (content[i - 1] ?? '');
    const prevOk = prev === '' || ALLOWED_BEFORE.test(prev);
    if (!prevOk) {
      i += 1;
      continue;
    }
    // 收集候选字符（成对全角括号保留在主体内）
    const j = scanTagBody(content, i + 1);
    let raw = content.slice(i + 1, j);
    // 去掉尾部 `/` `-` 与装饰性标点（不构成层）
    raw = raw.replace(TRIM_TAIL, '');
    if (raw.length === 0) {
      i += 1;
      continue;
    }
    // 跳过 URL 片段：`scheme://...#frag` 里的 `#`
    const before = content.slice(0, i);
    const wsIdx = Math.max(
      before.lastIndexOf(' '),
      before.lastIndexOf('\n'),
      before.lastIndexOf('\t'),
      before.lastIndexOf('\r'),
      before.lastIndexOf('（'),
    );
    const token = before.slice(wsIdx + 1);
    if (URL_PREFIX.test(token)) {
      i = j;
      continue;
    }
    const levels = raw.split('/');
    const valid =
      levels.length <= MAX_LEVELS &&
      levels.every((l) => l.length > 0) &&
      codePointLength(raw) <= MAX_CHARS;
    if (!valid) {
      i = j > i + 1 ? j : i + 1;
      continue;
    }
    tags.push({
      name: raw,
      key: tagNameKey(raw),
      start: i,
      end: i + 1 + raw.length,
      text: content.slice(i, i + 1 + raw.length),
    });
    i = i + 1 + raw.length;
  }
  return tags;
}

/** 取 content 中位置 j 处的完整码点（用于 Unicode 字符判断） */
function descent(content: string, j: number): string {
  const cp = content.codePointAt(j);
  if (cp === undefined) return '';
  return String.fromCodePoint(cp);
}

/** 去重后的标签（按首次出现顺序，key 去重） */
export function uniqueTags(content: string): TagRef[] {
  const seen = new Set<string>();
  const out: TagRef[] = [];
  for (const t of parseTags(content)) {
    if (seen.has(t.key)) continue;
    seen.add(t.key);
    out.push(t);
  }
  return out;
}

/**
 * 把正文中的标签按 `replace(tag)` 重写。`replace` 返回新的标签名（不含 `#`）；
 * 返回 null 表示删除该标签（连同前面的 `#`）。返回新字符串，不修改原值。
 */
export function rewriteTags(content: string, replace: (tag: TagRef) => string | null): string {
  const tags = parseTags(content);
  if (tags.length === 0) return content;
  let out = '';
  let cursor = 0;
  for (const tag of tags) {
    out += content.slice(cursor, tag.start);
    const next = replace(tag);
    if (next !== null) out += `#${next}`;
    cursor = tag.end;
  }
  out += content.slice(cursor);
  return out;
}

/** 重命名 / 合并标签：把 key 匹配的标签改成 `to`（不含 `#`），保留其余原文 */
export function renameTag(content: string, fromKey: string, to: string): string {
  const targetKey = tagNameKey(fromKey);
  return rewriteTags(content, (tag) => (tag.key === targetKey ? to : tag.name));
}
