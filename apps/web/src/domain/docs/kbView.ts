/** 知识库总览 / 首页 / 目录 / 树搜索的纯视图逻辑（M68-01）。 */
import type { LocalDoc, LocalKb } from '@note/sync';
import type { DocsLastRead } from './prefs.ts';
import { countChars, formatDocTime, markdownPlainText } from './markdown.ts';
import { compareSiblings, normalizeDocTree, reorderPatches, type DocTreeNode, type DocTreeResult, type MovePatch } from './tree.ts';

export type DocsSortKey = 'manual' | 'title' | 'updated' | 'created';
export const DOCS_SORT_KEYS: readonly DocsSortKey[] = ['manual', 'title', 'updated', 'created'];

export function isDocsSortKey(v: unknown): v is DocsSortKey {
  return v === 'manual' || v === 'title' || v === 'updated' || v === 'created';
}

function cmpId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareKbs(a: LocalKb, b: LocalKb): number {
  return a.sortOrder - b.sortOrder || a.createdAt - b.createdAt || cmpId(a.id, b.id);
}

/** 未删除的知识库（总览与切换器共用） */
export function visibleKbs(kbs: readonly LocalKb[]): LocalKb[] {
  return kbs.filter((k) => k.deletedAt === null).sort(compareKbs);
}

/** 总览分组：常用 = 置顶；全部 = 全部未删除知识库（排序一致） */
export function overviewGroups(kbs: readonly LocalKb[]): { pinned: LocalKb[]; all: LocalKb[] } {
  const all = visibleKbs(kbs);
  return { pinned: all.filter((k) => k.pinned), all };
}

/** 本地过滤：名称或描述包含查询（忽略大小写与首尾空白） */
export function filterKbs(kbs: readonly LocalKb[], query: string): LocalKb[] {
  const q = query.trim().toLowerCase();
  if (q.length === 0) return [...kbs];
  return kbs.filter((k) => k.title.toLowerCase().includes(q) || k.description.toLowerCase().includes(q));
}

interface DocCharsEntry {
  title: string;
  content: string;
  chars: number;
}

/** 去标记字数按文档缓存：标题或正文引用未变时复用，编辑一篇文档不重算整个知识库 */
const docCharsCache = new Map<string, DocCharsEntry>();
const DOC_CHARS_CACHE_LIMIT = 4096;

function docChars(doc: LocalDoc): number {
  const hit = docCharsCache.get(doc.id);
  if (hit && hit.title === doc.title && hit.content === doc.content) return hit.chars;
  const chars = countChars(doc.title) + countChars(markdownPlainText(doc.content));
  if (hit === undefined && docCharsCache.size >= DOC_CHARS_CACHE_LIMIT) docCharsCache.clear();
  docCharsCache.set(doc.id, { title: doc.title, content: doc.content, chars });
  return chars;
}

/** 知识库统计：未删除文档数、去标记字数、最近更新时间 */
export function kbStats(docs: readonly LocalDoc[], kbId: string): { docCount: number; wordCount: number; updatedAt: number | null } {
  let docCount = 0;
  let wordCount = 0;
  let updatedAt: number | null = null;
  for (const d of docs) {
    if (d.kbId !== kbId || d.deletedAt !== null) continue;
    docCount += 1;
    wordCount += docChars(d);
    if (updatedAt === null || d.updatedAt > updatedAt) updatedAt = d.updatedAt;
  }
  return { docCount, wordCount, updatedAt };
}

export interface KbOverviewSummary {
  docCount: number;
  updatedAt: number | null;
  latestDocId: string | null;
  latestTitle: string | null;
}

/** 总览卡片摘要：单遍统计存活文档与最近一篇，不解析正文算字数（总览不使用字数） */
export function kbOverviewSummaries(docs: readonly LocalDoc[]): Map<string, KbOverviewSummary> {
  const counts = new Map<string, number>();
  const latest = new Map<string, LocalDoc>();
  for (const d of docs) {
    if (d.deletedAt !== null) continue;
    counts.set(d.kbId, (counts.get(d.kbId) ?? 0) + 1);
    const prev = latest.get(d.kbId);
    if (!prev || d.updatedAt > prev.updatedAt || (d.updatedAt === prev.updatedAt && compareSiblings(d, prev) < 0)) {
      latest.set(d.kbId, d);
    }
  }
  const out = new Map<string, KbOverviewSummary>();
  for (const [kbId, docCount] of counts) {
    const doc = latest.get(kbId);
    out.set(kbId, {
      docCount,
      updatedAt: doc?.updatedAt ?? null,
      latestDocId: doc?.id ?? null,
      latestTitle: doc?.title ?? null,
    });
  }
  return out;
}

export type DocFreshness =
  | { unit: 'now' }
  | { unit: 'minute' | 'hour' | 'day'; count: number }
  | { unit: 'date'; label: string };

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** 卡片时间新鲜度：刚刚 / N 分钟前 / N 小时前 / N 天前（<7 天）/ 具体日期；未来时钟按刚刚处理 */
export function docFreshness(ts: number, now: number): DocFreshness {
  const diff = Math.max(0, now - ts);
  if (diff < MINUTE_MS) return { unit: 'now' };
  if (diff < HOUR_MS) return { unit: 'minute', count: Math.floor(diff / MINUTE_MS) };
  if (diff < DAY_MS) return { unit: 'hour', count: Math.floor(diff / HOUR_MS) };
  if (diff < 7 * DAY_MS) return { unit: 'day', count: Math.floor(diff / DAY_MS) };
  return { unit: 'date', label: formatDocTime(ts).slice(0, 10) };
}

/** 继续阅读入口（P1-3）：最近阅读的文档与知识库都存活才返回，已删或在回收站一律不渲染 */
export function continueReadingTarget(
  last: DocsLastRead | null,
  kbs: readonly LocalKb[],
  docs: readonly LocalDoc[],
): { kb: LocalKb; doc: LocalDoc } | null {
  if (!last) return null;
  const kb = kbs.find((k) => k.id === last.kbId);
  if (!kb || kb.deletedAt !== null) return null;
  const doc = docs.find((d) => d.id === last.docId);
  if (!doc || doc.deletedAt !== null || doc.kbId !== kb.id) return null;
  return { kb, doc };
}

/** 库内搜索匹配：标题包含查询（忽略大小写与首尾空白） */
export function docMatches(doc: LocalDoc, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q.length === 0) return true;
  return doc.title.toLowerCase().includes(q);
}

/** 库内搜索：命中文档 + 其祖先链都可见（祖先保留用于展开）；无匹配时两者为空 */
export function searchTree(docs: readonly LocalDoc[], kbId: string, query: string): { visible: Set<string>; matched: Set<string> } {
  const visible = new Set<string>();
  const matched = new Set<string>();
  const q = query.trim();
  if (q.length === 0) return { visible, matched };
  const alive = docs.filter((d) => d.kbId === kbId && d.deletedAt === null);
  const byId = new Map(alive.map((d) => [d.id, d]));
  for (const d of alive) {
    if (!docMatches(d, q)) continue;
    matched.add(d.id);
    visible.add(d.id);
    let cur = d.parentId ? byId.get(d.parentId) : undefined;
    const seen = new Set<string>([d.id]);
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      visible.add(cur.id);
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
  }
  return { visible, matched };
}

function compareByTitle(a: LocalDoc, b: LocalDoc): number {
  const at = a.title.trim();
  const bt = b.title.trim();
  if (at.length === 0 && bt.length === 0) return compareSiblings(a, b);
  if (at.length === 0) return 1;
  if (bt.length === 0) return -1;
  return at.localeCompare(bt, 'zh-Hans-CN', { numeric: true, sensitivity: 'base' }) || compareSiblings(a, b);
}

/** 按本机排序偏好比较同级文档：手动=sort_order；标题（空标题靠后）；最近更新/创建时间=倒序 */
export function compareDocsBy(key: DocsSortKey): (a: LocalDoc, b: LocalDoc) => number {
  if (key === 'title') return compareByTitle;
  if (key === 'updated') return (a, b) => b.updatedAt - a.updatedAt || compareSiblings(a, b);
  if (key === 'created') return (a, b) => b.createdAt - a.createdAt || compareSiblings(a, b);
  return compareSiblings;
}

function flattenTree(roots: DocTreeNode[], byId: Map<string, DocTreeNode>, flat: DocTreeNode[]): void {
  flat.length = 0;
  const walk = (nodes: DocTreeNode[]) => {
    for (const n of nodes) {
      flat.push(n);
      byId.set(n.doc.id, n);
      walk(n.children);
    }
  };
  walk(roots);
}

/** 归一化后按本机排序偏好重排每层子节点；不改 sort_order（手动模式才写） */
export function sortedTree(docs: readonly LocalDoc[], kbId: string, key: DocsSortKey): DocTreeResult {
  const result = normalizeDocTree(docs, kbId);
  if (key === 'manual') return result;
  const cmp = compareDocsBy(key);
  const sortNodes = (nodes: DocTreeNode[]) => {
    nodes.sort((a, b) => cmp(a.doc, b.doc));
    for (const n of nodes) sortNodes(n.children);
  };
  sortNodes(result.roots);
  const byId = new Map<string, DocTreeNode>();
  const flat: DocTreeNode[] = [];
  flattenTree(result.roots, byId, flat);
  return { roots: result.roots, byId, flat, orphans: result.orphans };
}

/** 非手动排序下拖动前固化显示顺序：逐层同级按当前显示顺序生成 sortOrder 补丁；手动排序返回空 */
export function displayedOrderPatches(docs: readonly LocalDoc[], kbId: string, key: DocsSortKey): MovePatch[] {
  if (key === 'manual') return [];
  const tree = sortedTree(docs, kbId, key);
  const patches: MovePatch[] = [];
  const visit = (nodes: readonly DocTreeNode[], parentId: string | null): void => {
    if (nodes.length > 0) patches.push(...reorderPatches(docs, kbId, parentId, nodes.map((n) => n.doc.id)));
    for (const n of nodes) visit(n.children, n.doc.id);
  };
  visit(tree.roots, null);
  return patches;
}

/** 目录页：前序展开；缩进最多 3 级（0..3），更深不再增加 */
export function tocRows(docs: readonly LocalDoc[], kbId: string): { doc: LocalDoc; indent: number }[] {
  return normalizeDocTree(docs, kbId).flat.map((n) => ({ doc: n.doc, indent: Math.min(Math.max(n.depth - 1, 0), 3) }));
}

/** 知识库首页目录行（P0-2）：前序展开，折叠集合隐藏其子树；缩进口径与目录页一致（0..3） */
export interface DirRow {
  doc: LocalDoc;
  indent: number;
  hasChildren: boolean;
}

export function dirRows(docs: readonly LocalDoc[], kbId: string, collapsed: ReadonlySet<string>): DirRow[] {
  const rows: DirRow[] = [];
  const walk = (nodes: DocTreeNode[]): void => {
    for (const n of nodes) {
      const hasChildren = n.children.length > 0;
      rows.push({ doc: n.doc, indent: Math.min(Math.max(n.depth - 1, 0), 3), hasChildren });
      if (hasChildren && !collapsed.has(n.doc.id)) walk(n.children);
    }
  };
  walk(normalizeDocTree(docs, kbId).roots);
  return rows;
}