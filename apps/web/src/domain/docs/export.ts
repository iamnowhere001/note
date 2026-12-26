/** 知识库文档导出纯函数：单篇 Markdown 渲染、文件名净化与批量 ZIP 打包（一篇文档对应一个 .md）。 */
import type { LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { writeZip, type ZipFile } from '../transfer/zip.ts';
import { normalizeDocTree } from './tree.ts';

const enc = new TextEncoder();
const MAX_NAME_CHARS = 60;
const ILLEGAL_NAME = /[\\/:*?"<>|\u0000-\u001f]+/g;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 文件名净化：非法字符转 `-`、空白折叠、去首尾点与空格、截断 60 字；空结果回落「未命名文档」 */
export function safeDocFileName(title: string): string {
  const cleaned = title
    .replace(ILLEGAL_NAME, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s-]+|[.\s-]+$/g, '');
  const clipped = [...cleaned].slice(0, MAX_NAME_CHARS).join('').trim().replace(/[. -]+$/g, '');
  return clipped.length > 0 ? clipped : DOCS_COPY.docsUnnamed;
}

/** 单篇导出文件名：`<净化标题>.md` */
export function docExportFileName(title: string): string {
  return `${safeDocFileName(title)}.md`;
}

/** 文档正文渲染：文首 `# 标题` + 原样正文，末尾保证换行（与 Markdown 导入的标题规则可往返） */
export function renderDocMarkdown(doc: Pick<LocalDoc, 'title' | 'content'>): string {
  const title = doc.title.trim() || DOCS_COPY.docsUnnamed;
  const body = doc.content.replace(/^\n+/, '');
  if (body.trim().length === 0) return `# ${title}\n`;
  return `# ${title}\n\n${body.replace(/\n+$/, '')}\n`;
}

export interface KbExportEntry {
  id: string;
  title: string;
  depth: number;
}

/** 批量导出候选：当前知识库未删文档，按文档树前序排列并带层级（选择对话框按此渲染） */
export function kbExportEntries(docs: readonly LocalDoc[], kbId: string): KbExportEntry[] {
  return normalizeDocTree(docs, kbId).flat.map((node) => ({
    id: node.doc.id,
    title: node.doc.title.trim() || DOCS_COPY.docsUnnamed,
    depth: node.depth,
  }));
}

/** 批量导出 ZIP 文件名：`<净化知识库名>-YYYY-MM-DD.zip` */
export function kbExportFileName(kbTitle: string, now = Date.now()): string {
  return `${safeDocFileName(kbTitle)}-${dayKey(now)}.zip`;
}

export interface KbExportResult {
  filename: string;
  bytes: Uint8Array;
  count: number;
  paths: string[];
}

/**
 * 打包选中的未删文档：一篇文档一个 `.md`（树前序；同名按 `-2`、`-3` 去重，大小写不敏感）。
 * 未选中、已删、别库文档都不进包；空选择得到 0 个文件的空 ZIP。
 */
export function buildKbExportZip(
  kb: Pick<LocalKb, 'id' | 'title'>,
  docs: readonly LocalDoc[],
  selectedIds: ReadonlySet<string>,
  now = Date.now(),
): KbExportResult {
  const ordered = normalizeDocTree(docs, kb.id)
    .flat.map((node) => node.doc)
    .filter((doc) => selectedIds.has(doc.id));
  const used = new Set<string>();
  const files: ZipFile[] = [];
  for (const doc of ordered) {
    const base = safeDocFileName(doc.title);
    let name = `${base}.md`;
    let n = 2;
    while (used.has(name.toLowerCase())) {
      name = `${base}-${n}.md`;
      n += 1;
    }
    used.add(name.toLowerCase());
    files.push({ path: name, data: enc.encode(renderDocMarkdown(doc)) });
  }
  return {
    filename: kbExportFileName(kb.title, now),
    bytes: writeZip(files, new Date(now)),
    count: files.length,
    paths: files.map((f) => f.path),
  };
}