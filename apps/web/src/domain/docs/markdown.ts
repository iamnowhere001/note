/** 文档阅读纯函数（M67-01）：标题 slug、链接分类、图片地址分类、字数。mdast 解析在 components/docs/parse.ts。 */

export type DocLinkKind = 'external' | 'mailto' | 'note' | 'doc' | 'attachment' | 'invalid';

export interface DocLink {
  kind: DocLinkKind;
  /** 归一化后的 href（外链原样、站内去掉 scheme） */
  href: string;
  /** 外链域名（去掉 www.）；非外链为 null */
  domain: string | null;
  /** doc: 链接可带的标题锚点 slug */
  slug: string | null;
}

const SCHEME = /^([a-zA-Z][a-zA-Z0-9+.-]*):/;
const EXTERNAL_IMAGE = /^https?:\/\//i;

function parseHttpUrl(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/** 链接白名单：http/https/mailto/note/doc/attachment；其余 scheme 与相对路径一律 invalid（只显示文本） */
export function classifyLink(input: string): DocLink {
  const raw = input.trim();
  const m = SCHEME.exec(raw);
  if (!m) return { kind: 'invalid', href: raw, domain: null, slug: null };
  const scheme = (m[1] ?? '').toLowerCase();
  const rest = raw.slice(m[0].length);
  if (scheme === 'http' || scheme === 'https') {
    const url = parseHttpUrl(raw);
    if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
      return { kind: 'invalid', href: raw, domain: null, slug: null };
    }
    const host = url.hostname.replace(/^www\./i, '');
    return { kind: 'external', href: url.href, domain: host || null, slug: null };
  }
  if (scheme === 'mailto') {
    return rest.trim().length > 0
      ? { kind: 'mailto', href: raw, domain: null, slug: null }
      : { kind: 'invalid', href: raw, domain: null, slug: null };
  }
  if (scheme === 'note') {
    const id = rest.trim();
    return id.length > 0
      ? { kind: 'note', href: id, domain: null, slug: null }
      : { kind: 'invalid', href: raw, domain: null, slug: null };
  }
  if (scheme === 'doc') {
    const [idPart, ...hashParts] = rest.trim().split('#');
    const id = (idPart ?? '').trim();
    if (id.length === 0) return { kind: 'invalid', href: raw, domain: null, slug: null };
    const slugText = hashParts.join('#').trim();
    return { kind: 'doc', href: id, domain: null, slug: slugText.length > 0 ? decodeSafe(slugText) : null };
  }
  if (scheme === 'attachment') {
    const id = rest.trim();
    return id.length > 0
      ? { kind: 'attachment', href: id, domain: null, slug: null }
      : { kind: 'invalid', href: raw, domain: null, slug: null };
  }
  return { kind: 'invalid', href: raw, domain: null, slug: null };
}

function decodeSafe(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** 图片地址只接受 http(s) 外链（点击后加载）与 attachment: 本地附件；data:/file:/javascript: 拒绝 */
export function classifyImage(src: string): { kind: 'attachment'; id: string } | { kind: 'external'; href: string; domain: string } | { kind: 'invalid' } {
  const raw = src.trim();
  if (raw.toLowerCase().startsWith('attachment:')) {
    const id = raw.slice('attachment:'.length).trim();
    return id.length > 0 ? { kind: 'attachment', id } : { kind: 'invalid' };
  }
  if (EXTERNAL_IMAGE.test(raw)) {
    const url = parseHttpUrl(raw);
    if (!url) return { kind: 'invalid' };
    return { kind: 'external', href: url.href, domain: url.hostname.replace(/^www\./i, '') };
  }
  return { kind: 'invalid' };
}

/** 标题 slug：NFKC → 小写 → 去标点/emoji → 空白转 `-`；保留中文；空结果 `section` */
export function slugifyHeading(text: string): string {
  const normalized = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return normalized.length > 0 ? normalized : 'section';
}

/** 同文档内 slug 去重：重复追加 `-2`、`-3`… */
export function createSlugger(): (text: string) => string {
  const used = new Map<string, number>();
  return (text: string) => {
    const base = slugifyHeading(text);
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  };
}

/** 字数：去 Markdown 标记后的非空白码点数（标题 + 正文纯文本由调用方传入） */
export function countChars(plainText: string): number {
  return plainText.replace(/\s+/g, '').length;
}

/** 轻量去 Markdown 标记（字数统计/列表预览用，不替代阅读器的 mdast 解析） */
export function markdownPlainText(src: string): string {
  return src
    .replace(/^```[^\n]*\n?([\s\S]*?)```/gm, '$1')
    .replace(/^~~~[^\n]*\n?([\s\S]*?)~~~/gm, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, '')
    .replace(/^\s*\|?[\s:-]+\|[\s|:-]*$/gm, ' ')
    .replace(/[*_~`#|>]/g, ' ');
}

/** 本地时间格式 YYYY-MM-DD HH:mm（文档元信息用） */
export function formatDocTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}