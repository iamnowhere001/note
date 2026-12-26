/** 标签计数、多级标签树与按标签 / 日期筛选（M101-04 自 view.ts 拆出；纯函数、无 DOM 依赖）。 */
import { isTagBoundary, parseTags, tagNameKey } from '@note/core';
import type { TagMetaMap } from '../tags/tagMeta.ts';
import { activeNotes, dateKey, type NoteView } from './viewBase.ts';
import { cachedUniqueTags } from './viewText.ts';

export interface TagCount {
  key: string;
  name: string;
  count: number;
}

export function tagCounts(notes: NoteView[]): TagCount[] {
  const map = new Map<string, TagCount>();
  for (const n of activeNotes(notes)) {
    for (const t of cachedUniqueTags(n.content)) {
      const cur = map.get(t.key);
      if (cur) cur.count += 1;
      else map.set(t.key, { key: t.key, name: t.name, count: 1 });
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
}

export interface TagNode {
  /** 完整 key（NFKC + 小写，含 `/`） */
  key: string;
  /** 完整显示名（保留首次出现写法） */
  name: string;
  /** 本层段名 */
  segment: string;
  /** 精确贴这个标签的笔记数 */
  selfCount: number;
  /** 自身及所有子孙标签下的去重笔记数 */
  totalCount: number;
  /** 是否置顶（来自标签元数据） */
  pinned: boolean;
  /** 自定义图标（emoji/符号），无则为 null（展示为 #） */
  icon: string | null;
  /** 同级自定义排序序号，无则为 null（按默认：笔记数倒序、名称） */
  order: number | null;
  children: TagNode[];
}

interface MutableTagNode {
  key: string;
  name: string;
  segment: string;
  selfCount: number;
  totalCount: number;
  /** 最近一次计入 totalCount 的笔记 id：同一张笔记命中父子多个标签时只计一次，无需为每个节点保留全量 Set */
  lastNoteId: string;
  children: Map<string, MutableTagNode>;
}

/** 由正文标签构建多级树：缺失的前缀自动补齐；父节点计数按笔记去重聚合子树；置顶不改变树内排序 */
export function buildTagTree(notes: NoteView[], meta: TagMetaMap = {}): TagNode[] {
  const roots = new Map<string, MutableTagNode>();
  for (const n of activeNotes(notes)) {
    for (const t of cachedUniqueTags(n.content)) {
      const keySegs = t.key.split('/');
      const nameSegs = t.name.split('/');
      let level = roots;
      let node: MutableTagNode | undefined;
      let key = '';
      let name = '';
      for (let i = 0; i < keySegs.length; i += 1) {
        const seg = keySegs[i] ?? '';
        key = i === 0 ? seg : `${key}/${seg}`;
        const nameSeg = nameSegs[i] ?? seg;
        name = i === 0 ? nameSeg : `${name}/${nameSeg}`;
        node = level.get(key);
        if (!node) {
          node = { key, name, segment: nameSeg, selfCount: 0, totalCount: 0, lastNoteId: '', children: new Map() };
          level.set(key, node);
        }
        if (node.lastNoteId !== n.id) {
          node.lastNoteId = n.id;
          node.totalCount += 1;
        }
        level = node.children;
      }
      if (node) node.selfCount += 1;
    }
  }
  return toTagNodes(roots, meta);
}

function toTagNodes(map: Map<string, MutableTagNode>, meta: TagMetaMap): TagNode[] {
  return [...map.values()]
    .map((m) => ({
      key: m.key,
      name: m.name,
      segment: m.segment,
      selfCount: m.selfCount,
      totalCount: m.totalCount,
      pinned: meta[m.key]?.pinned === true,
      icon: meta[m.key]?.icon ?? null,
      order: meta[m.key]?.order ?? null,
      children: toTagNodes(m.children, meta),
    }))
    .sort((a, b) => {
      if (a.order !== null || b.order !== null) {
        if (a.order === null) return 1;
        if (b.order === null) return -1;
        if (a.order !== b.order) return a.order - b.order;
      }
      return b.totalCount - a.totalCount || a.name.localeCompare(b.name, 'zh-CN');
    });
}

export function findTagNode(nodes: TagNode[], key: string): TagNode | null {
  for (const node of nodes) {
    if (node.key === key) return node;
    if (key.startsWith(`${node.key}/`)) return findTagNode(node.children, key);
  }
  return null;
}

/** 置顶标签单独一块的扁平列表：按树内先序收集，显示完整路径且不带子级 */
export function pinnedTagList(nodes: readonly TagNode[]): TagNode[] {
  const out: TagNode[] = [];
  const walk = (list: readonly TagNode[]) => {
    for (const node of list) {
      if (node.pinned) out.push({ ...node, segment: node.name, children: [] });
      walk(node.children);
    }
  };
  walk(nodes);
  return out;
}

/** 从顶层到自身的 key 链，如 `a/b/c` → `['a', 'a/b', 'a/b/c']` */
export function tagAncestors(key: string): string[] {
  const segs = tagNameKey(key).split('/');
  return segs.map((_, i) => segs.slice(0, i + 1).join('/'));
}

/** 标签筛选：`读书/认知` 只匹配自身；末尾带 `/*` 匹配自身及所有子标签 */
export function filterByTag<T extends NoteView>(notes: T[], tagQuery: string): T[] {
  const raw = tagNameKey(tagQuery.replace(/^#/, ''));
  const prefix = raw.endsWith('/*');
  const key = prefix ? raw.slice(0, -2) : raw;
  return activeNotes(notes).filter((n) =>
    cachedUniqueTags(n.content).some((t) => (prefix ? t.key === key || t.key.startsWith(`${key}/`) : t.key === key)),
  );
}

/** 按本地创建日期筛选未删除笔记（日期键格式见 dateKey，如 2026-12-21） */
export function notesOnDate<T extends NoteView>(notes: T[], date: string): T[] {
  return activeNotes(notes).filter((n) => dateKey(n.createdAt) === date);
}

/** 标签页输入台：正文没写当前标签（或其子标签）时自动补上，已有则不重复 */
export function appendTagIfMissing(content: string, tagName: string): string {
  const trimmed = content.trim();
  const key = tagNameKey(tagName);
  const has = parseTags(trimmed).some((t) => t.key === key || t.key.startsWith(`${key}/`));
  if (has) return trimmed;
  if (trimmed.length === 0) return `#${tagName}`;
  // 只有结尾的 `#` 前面是合法边界（行首/空白/标点）时才能直接拼接，否则补空格，避免 `foo#标签` 不被识别
  if (trimmed.endsWith('#') && isTagBoundary(trimmed.length === 1 ? '' : (trimmed[trimmed.length - 2] ?? ''))) {
    return `${trimmed}${tagName}`;
  }
  return `${trimmed} #${tagName}`;
}