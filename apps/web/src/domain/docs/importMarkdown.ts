/**
 * 知识库批量导入 Markdown（M73-01）：纯函数——单文件解析（标题 / 正文 / 拒绝原因）与多文件导入计划。
 * 一个 `.md` 文件对应一篇文档；不联网、不依赖 DOM。
 */
import { DOC_LIMITS } from '@note/core';

export type MarkdownSkipReason = 'unsupported' | 'encoding' | 'too-large';

export interface MarkdownUpload {
  name: string;
  bytes: Uint8Array;
}

export interface ImportedMarkdownDoc {
  /** 文件名（不含目录，用于结果提示） */
  name: string;
  title: string;
  content: string;
}

export interface SkippedMarkdown {
  name: string;
  reason: MarkdownSkipReason;
}

export interface MarkdownImportPlan {
  docs: ImportedMarkdownDoc[];
  skipped: SkippedMarkdown[];
}

export type ParseMarkdownResult =
  | { ok: true; doc: { title: string; content: string } }
  | { ok: false; reason: MarkdownSkipReason };

const MD_EXT = /\.(?:md|markdown)$/i;
const utf8 = new TextDecoder('utf-8', { fatal: true });

/** 去 BOM、CRLF/CR 归一为 LF */
export function normalizeMarkdownText(text: string): string {
  const noBom = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  return noBom.replace(/\r\n?/g, '\n');
}

function baseName(path: string): string {
  const norm = path.replace(/\\/g, '/');
  return norm.slice(norm.lastIndexOf('/') + 1);
}

function unquote(raw: string): string {
  const s = raw.trim();
  if (s.length >= 2) {
    const first = s[0];
    const last = s[s.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) return s.slice(1, -1).trim();
  }
  return s;
}

/** frontmatter 闭合行下标；没有合法开头或未闭合返回 -1 */
function frontmatterEnd(lines: readonly string[]): number {
  if (lines.length === 0 || (lines[0] ?? '').trim() !== '---') return -1;
  for (let i = 1; i < lines.length; i += 1) {
    const line = (lines[i] ?? '').trim();
    if (line === '---' || line === '...') return i;
  }
  return -1;
}

function frontmatterTitle(lines: readonly string[], end: number): string {
  for (let i = 1; i < end; i += 1) {
    const m = /^title\s*:\s*(.*)$/i.exec(lines[i] ?? '');
    if (m) return unquote(m[1] ?? '');
  }
  return '';
}

/** 文首第一个 ATX H1：跳过 frontmatter 与空行后，首个非空行须为单井号标题 */
function leadingH1(lines: readonly string[], from: number): { title: string; line: number } | null {
  for (let i = from; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (line.trim() === '') continue;
    const m = /^ {0,3}#(?:[ \t]+(.*?))?[ \t]*#*[ \t]*$/.exec(line);
    if (!m) return null;
    const title = (m[1] ?? '').trim();
    return title.length > 0 ? { title, line: i } : null;
  }
  return null;
}

function clampTitle(title: string): string {
  return title.length > DOC_LIMITS.docTitle ? title.slice(0, DOC_LIMITS.docTitle).trimEnd() : title;
}

/** 解析单个上传文件：校验类型与编码，按 frontmatter title → 文首 H1 → 文件名顺序取标题 */
export function parseMarkdownUpload(file: MarkdownUpload): ParseMarkdownResult {
  const base = baseName(file.name);
  if (!MD_EXT.test(base)) return { ok: false, reason: 'unsupported' };
  let decoded: string;
  try {
    decoded = utf8.decode(file.bytes);
  } catch {
    return { ok: false, reason: 'encoding' };
  }
  const text = normalizeMarkdownText(decoded);
  const lines = text.split('\n');
  const end = frontmatterEnd(lines);
  let title = end > 0 ? frontmatterTitle(lines, end) : '';
  let content = text;
  if (title.length === 0) {
    const h1 = leadingH1(lines, end > 0 ? end + 1 : 0);
    if (h1) {
      title = h1.title;
      const kept = lines.slice();
      kept.splice(h1.line, 1);
      content = kept.join('\n').replace(/^\n+/, '');
    }
  }
  if (title.length === 0) title = base.replace(MD_EXT, '').trim();
  if (content.length > DOC_LIMITS.docContent) return { ok: false, reason: 'too-large' };
  return { ok: true, doc: { title: clampTitle(title), content } };
}

/** 多文件导入计划：逐文件独立判定，跳过项带上原因；允许同名（不覆盖已有文档） */
export function planMarkdownImport(files: readonly MarkdownUpload[]): MarkdownImportPlan {
  const docs: ImportedMarkdownDoc[] = [];
  const skipped: SkippedMarkdown[] = [];
  for (const file of files) {
    const name = baseName(file.name);
    const parsed = parseMarkdownUpload(file);
    if (parsed.ok) docs.push({ name, title: parsed.doc.title, content: parsed.doc.content });
    else skipped.push({ name, reason: parsed.reason });
  }
  return { docs, skipped };
}
