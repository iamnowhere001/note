/**
 * 知识库 / 文档的导出与 ZIP 备份解析（ADR-0061）：保留 id、树、排序、时间戳与附件关联。
 * 全程纯函数；JSON 是还原的权威格式，Markdown 树只作人读副本。
 */
import { DOC_ICONS } from '@note/core';
import type { LocalDoc, LocalKb } from '@note/sync';
import { isRecord } from '../common/guards.ts';
import type { ZipFile } from './zip.ts';

export interface DocsBundle {
  kbs: LocalKb[];
  docs: LocalDoc[];
}

export const DOCS_BUNDLE_SCHEMA_VERSION = 1;
export const DOCS_KB_FILE = 'knowledge-bases.json';
export const DOCS_DOCS_FILE = 'docs.json';

const enc = new TextEncoder();
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const MAX_SEGMENT_BYTES = 80;

function truncateUtf8(input: string, maxBytes: number): string {
  if (enc.encode(input).length <= maxBytes) return input;
  let out = '';
  let bytes = 0;
  for (const ch of input) {
    const size = enc.encode(ch).length;
    if (bytes + size > maxBytes) break;
    out += ch;
    bytes += size;
  }
  return out;
}

/** 跨平台文件名清洗：控制字符 / 保留符号 / 尾部点与空格 / Windows 保留名 / 80 字节上限 */
export function sanitizePathSegment(raw: string, fallback: string): string {
  let text = [...raw.normalize('NFC')]
    .filter((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code >= 0x20 && code !== 0x7f;
    })
    .join('');
  text = text.replace(/[\\/:*?"<>|]/g, '_').replace(/[. ]+$/g, '').trim();
  text = truncateUtf8(text, MAX_SEGMENT_BYTES).replace(/[. ]+$/g, '');
  if (!text) text = fallback;
  if (WINDOWS_RESERVED.test(text)) text = `_${text}`;
  return text;
}

function uniqueSegment(base: string, used: Set<string>): string {
  if (!used.has(base)) return base;
  for (let i = 2; i < 1000; i += 1) {
    const candidate = `${base}-${i}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${base}-${used.size + 1}`;
}

function docTreeSegments(doc: LocalDoc, byId: Map<string, LocalDoc>, fallback: string): string[] {
  const segments: string[] = [];
  const seen = new Set<string>([doc.id]);
  let cur: LocalDoc | undefined = doc;
  let guard = 0;
  while (cur && guard < 32) {
    const name = sanitizePathSegment(cur.title, fallback);
    segments.unshift(name === fallback ? fallback : name);
    guard += 1;
    if (!cur.parentId || seen.has(cur.parentId)) break;
    seen.add(cur.parentId);
    cur = byId.get(cur.parentId);
  }
  if (segments.length === 0) segments.push(fallback);
  return segments;
}

export interface DocsBundleFiles {
  files: ZipFile[];
  /** 文档 id → ZIP 内相对路径（写入 docs.json 的 paths） */
  paths: Record<string, string>;
}

/** 构建 knowledge-bases.json、docs.json（含 id ↔ 导出路径）与 docs/<库>/<树路径>.md */
export function buildDocsBundleFiles(bundle: DocsBundle, exportedAt: string): DocsBundleFiles {
  const kbs = [...bundle.kbs].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const docs = [...bundle.docs].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const kbDir = new Map<string, string>();
  const usedDirs = new Set<string>();
  for (const kb of kbs) {
    const dir = uniqueSegment(sanitizePathSegment(kb.title, '未命名知识库'), usedDirs);
    usedDirs.add(dir);
    kbDir.set(kb.id, dir);
  }
  const byId = new Map(docs.map((d) => [d.id, d]));
  const usedPaths = new Set<string>();
  const paths: Record<string, string> = {};
  const mdFiles: ZipFile[] = [];
  for (const doc of docs) {
    if (doc.deletedAt !== null) continue;
    const dir = kbDir.get(doc.kbId) ?? uniqueSegment('未命名知识库', usedDirs);
    const segments = docTreeSegments(doc, byId, '未命名文档');
    let path = `docs/${dir}/${segments.join('/')}.md`;
    if (usedPaths.has(path)) {
      let i = 2;
      while (usedPaths.has(`docs/${dir}/${segments.join('/')}-${i}.md`)) i += 1;
      path = `docs/${dir}/${segments.join('/')}-${i}.md`;
    }
    usedPaths.add(path);
    paths[doc.id] = path;
    const title = doc.title.trim() || '未命名文档';
    const body = doc.content.length > 0 ? `${doc.content}\n` : '';
    mdFiles.push({ path, data: enc.encode(`# ${title}\n\n${body}`) });
  }
  const kbJson = enc.encode(
    JSON.stringify({ app: 'note', schemaVersion: DOCS_BUNDLE_SCHEMA_VERSION, exportedAt, knowledgeBases: kbs }, null, 2),
  );
  const docsJson = enc.encode(
    JSON.stringify({ app: 'note', schemaVersion: DOCS_BUNDLE_SCHEMA_VERSION, exportedAt, docs, paths }, null, 2),
  );
  return {
    paths,
    files: [
      { path: DOCS_KB_FILE, data: kbJson },
      { path: DOCS_DOCS_FILE, data: docsJson },
      ...mdFiles,
    ],
  };
}

function isNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function normalizeIcon(v: unknown): LocalKb['icon'] {
  return typeof v === 'string' && (DOC_ICONS as readonly string[]).includes(v) ? (v as LocalKb['icon']) : null;
}

function normalizeKb(v: unknown): LocalKb | null {
  if (!isRecord(v)) return null;
  if (typeof v.id !== 'string' || !v.id || !isNumber(v.createdAt)) return null;
  return {
    id: v.id,
    title: typeof v.title === 'string' ? v.title : '',
    description: typeof v.description === 'string' ? v.description : '',
    icon: normalizeIcon(v.icon),
    sortOrder: isNumber(v.sortOrder) ? v.sortOrder : 0,
    pinned: v.pinned === true,
    createdAt: v.createdAt,
    updatedAt: isNumber(v.updatedAt) ? v.updatedAt : v.createdAt,
    deletedAt: isNumber(v.deletedAt) ? v.deletedAt : null,
    serverRev: isNumber(v.serverRev) && v.serverRev >= 0 ? Math.trunc(v.serverRev) : 0,
    dirty: v.dirty === true,
    localEditSeq: isNumber(v.localEditSeq) && v.localEditSeq >= 0 ? Math.trunc(v.localEditSeq) : 0,
    neverSynced: v.neverSynced === true,
  };
}

function normalizeDoc(v: unknown): LocalDoc | null {
  if (!isRecord(v)) return null;
  if (typeof v.id !== 'string' || !v.id || typeof v.kbId !== 'string' || !isNumber(v.createdAt)) return null;
  const createdAt = v.createdAt;
  return {
    id: v.id,
    kbId: v.kbId,
    parentId: typeof v.parentId === 'string' && v.parentId ? v.parentId : null,
    title: typeof v.title === 'string' ? v.title : '',
    content: typeof v.content === 'string' ? v.content : '',
    icon: normalizeIcon(v.icon),
    sortOrder: isNumber(v.sortOrder) ? v.sortOrder : 0,
    pinned: v.pinned === true,
    createdAt,
    clientCreatedAt: isNumber(v.clientCreatedAt) ? v.clientCreatedAt : createdAt,
    updatedAt: isNumber(v.updatedAt) ? v.updatedAt : createdAt,
    deletedAt: isNumber(v.deletedAt) ? v.deletedAt : null,
    conflictOf: typeof v.conflictOf === 'string' ? v.conflictOf : null,
    attachmentIds: Array.isArray(v.attachmentIds)
      ? v.attachmentIds.filter((x): x is string => typeof x === 'string')
      : [],
    serverRev: isNumber(v.serverRev) && v.serverRev >= 0 ? Math.trunc(v.serverRev) : 0,
    dirty: v.dirty === true,
    localEditSeq: isNumber(v.localEditSeq) && v.localEditSeq >= 0 ? Math.trunc(v.localEditSeq) : 0,
    neverSynced: v.neverSynced === true,
  };
}

function parseJsonList(raw: Uint8Array, key: 'knowledgeBases' | 'docs'): unknown[] {
  const parsed: unknown = JSON.parse(new TextDecoder().decode(raw));
  if (Array.isArray(parsed)) return parsed;
  if (isRecord(parsed) && Array.isArray(parsed[key])) return parsed[key];
  return [];
}

/** 从 ZIP 文件列表读取文档段；两个文件都不存在时返回 null（旧备份只含卡片） */
export function parseDocsBundleFromZip(files: ZipFile[]): DocsBundle | null {
  const kbFile = files.find((f) => f.path === DOCS_KB_FILE);
  const docsFile = files.find((f) => f.path === DOCS_DOCS_FILE);
  if (!kbFile && !docsFile) return null;
  const kbs: LocalKb[] = [];
  if (kbFile) {
    for (const item of parseJsonList(kbFile.data, 'knowledgeBases')) {
      const kb = normalizeKb(item);
      if (kb) kbs.push(kb);
    }
  }
  const kbIds = new Set(kbs.map((k) => k.id));
  const docs: LocalDoc[] = [];
  if (docsFile) {
    for (const item of parseJsonList(docsFile.data, 'docs')) {
      const doc = normalizeDoc(item);
      if (doc && kbIds.has(doc.kbId)) docs.push(doc);
    }
  }
  return { kbs, docs };
}

/** 从本地库收集文档段（导出 / 每周备份共用）：store 需已挂载文档 API */
export interface DocsBundleSource {
  listKbs?: () => LocalKb[];
  listDocs?: () => LocalDoc[];
}

export function collectDocsBundle(store: DocsBundleSource): DocsBundle {
  return {
    kbs: typeof store.listKbs === 'function' ? store.listKbs() : [],
    docs: typeof store.listDocs === 'function' ? store.listDocs() : [],
  };
}

/** 活跃文档 / 知识库引用的附件 id（导出、备份、导入恢复共用） */
export function activeDocsAttachmentIds(bundle: DocsBundle | null | undefined): Set<string> {
  const ids = new Set<string>();
  if (!bundle) return ids;
  const activeKbs = new Set(bundle.kbs.filter((k) => k.deletedAt === null).map((k) => k.id));
  for (const doc of bundle.docs) {
    if (doc.deletedAt !== null || !activeKbs.has(doc.kbId)) continue;
    for (const id of doc.attachmentIds) ids.add(id);
  }
  return ids;
}