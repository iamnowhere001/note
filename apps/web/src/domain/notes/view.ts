/** 纯视图计算（无 DOM 依赖，全部可单测）。界面只读本地笔记，这些函数负责分组、统计、搜索与筛选。 */
import {
  isTagBoundary,
  matchesPostFilter,
  normalizeText,
  parseSearchQuery,
  parseTags,
  tagNameKey,
  type SearchFilters,
  type TagRef,
} from '@note/core';
import type { TagMetaMap } from '../tags/tagMeta.ts';
import { richToPlain } from '../rich/richText.ts';

export interface NoteView {
  id: string;
  content: string;
  createdAt: number;
  updatedAt?: number;
  pinned: boolean;
  deletedAt: number | null;
  conflictOf: string | null;
  attachmentIds: string[];
  unlockAt?: number | null;
}

/** 日签（日历撕页）：月栏 / 大号日数字 / 标题（今天 · 昨天 · 周几）/ 跨年时补年份 */
export interface DayFolio {
  month: string;
  day: string;
  title: string;
  year: string | null;
}

export interface DayGroup<T extends NoteView> {
  key: string;
  label: string;
  /** 日签字段（按日分组时提供；按年等其他分组可省略，回退为文字标题） */
  folio?: DayFolio;
  notes: T[];
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

/** 派生结果按正文缓存：上限留足个人笔记规模（上万张），超出时按 FIFO 淘汰最旧条目而非整表清空（避免大库反复抖动） */
const DERIVED_CACHE_LIMIT = 50_000;
const charCountCache = new Map<string, number>();
const tagsCache = new Map<string, TagRef[]>();
const uniqueTagsCache = new Map<string, TagRef[]>();
const splitCache = new Map<string, { body: string; tags: TagRef[] }>();

function memoPut<V>(map: Map<string, V>, key: string, value: V): V {
  if (map.size >= DERIVED_CACHE_LIMIT) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
  return value;
}

export function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// 单日区间缓存：时间线、统计、热力图按时间有序遍历，绝大多数相邻时间戳落在同一天，命中时无需再构造 Date
let dayKeyStart = Number.NaN;
let dayKeyEnd = Number.NaN;
let dayKeyValue = '';

export function dateKey(ts: number): string {
  if (ts >= dayKeyStart && ts < dayKeyEnd) return dayKeyValue;
  const d = new Date(ts);
  const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (!Number.isFinite(ts)) return value;
  d.setHours(0, 0, 0, 0);
  const next = new Date(d);
  next.setDate(next.getDate() + 1);
  dayKeyStart = d.getTime();
  dayKeyEnd = next.getTime();
  dayKeyValue = value;
  return value;
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 笔记菜单里的「写于 / 编辑于」短时间：同年省略年份，跨年补年份 */
export function formatMonthDayTime(ts: number, now: number): string {
  const d = new Date(ts);
  const base = `${d.getMonth() + 1}月${d.getDate()}日 ${formatTime(ts)}`;
  return d.getFullYear() === new Date(now).getFullYear() ? base : `${d.getFullYear()}年${base}`;
}

export function formatFullDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]} ${formatTime(ts)}`;
}

/** 笔记时间（参考 flomo）：完整日期时间 YYYY-MM-DD HH:mm，笔记脱离分组头也能独立读出时间 */
export function formatCardTime(ts: number): string {
  return `${dateKey(ts)} ${formatTime(ts)}`;
}

/** 回收站「删除于」：精确到秒 YYYY-MM-DD HH:mm:ss（同一分钟内反复删除也能分辨先后） */
export function formatDateTimeSec(ts: number): string {
  return `${dateKey(ts)} ${formatTime(ts)}:${String(new Date(ts).getSeconds()).padStart(2, '0')}`;
}

/**
 * 笔记展示用：把正文里的 `#标签` 剥离出来，交给笔记顶部胶囊行（标签去重保序）。
 * 剥离时连同标签后紧跟的一个空格 / 独占行时的换行一起移除，避免正文留下空洞；多行结构保留。
 */
export function splitCardTags(content: string): { body: string; tags: TagRef[] } {
  const hit = splitCache.get(content);
  if (hit) return hit;
  const refs = cachedParseTags(content);
  let result: { body: string; tags: TagRef[] };
  if (refs.length === 0) {
    result = { body: content, tags: [] };
  } else {
    let body = '';
    let pos = 0;
    for (const ref of refs) {
      let end = ref.end;
      if (content[end] === ' ') end += 1;
      else if (content[end] === '\n' && (ref.start === 0 || content[ref.start - 1] === '\n')) end += 1;
      body += content.slice(pos, ref.start);
      pos = end;
    }
    body += content.slice(pos);
    body = body
      .split('\n')
      .map((line) => line.replace(/[ \t]+$/g, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    // 直接对已解析的 refs 去重保序，避免再完整解析一遍标签
    const tags: TagRef[] = [];
    const seen = new Set<string>();
    for (const ref of refs) {
      if (seen.has(ref.key)) continue;
      seen.add(ref.key);
      tags.push(ref);
    }
    result = { body, tags };
  }
  return memoPut(splitCache, content, result);
}

export function dayLabel(ts: number, now: number): string {
  const today = startOfLocalDay(now);
  const target = startOfLocalDay(ts);
  if (target === today) return '今天';
  // 用本地日历回退一天，避免夏令时切换日「今天 - 24h」不等于昨天零点
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (target === yesterday.getTime()) return '昨天';
  const d = new Date(ts);
  const base = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
  return d.getFullYear() === new Date(now).getFullYear() ? base : `${d.getFullYear()}年${base}`;
}

/** 日签结构化字段：与 dayLabel 同源（今天 / 昨天 / 周几），供日分组头排版使用 */
export function dayFolioOf(ts: number, now: number): DayFolio {
  const d = new Date(ts);
  const label = dayLabel(ts, now);
  return {
    month: `${d.getMonth() + 1}月`,
    day: String(d.getDate()),
    title: label === '今天' || label === '昨天' ? label : (WEEKDAYS[d.getDay()] ?? ''),
    year: d.getFullYear() === new Date(now).getFullYear() ? null : String(d.getFullYear()),
  };
}

export function activeNotes<T extends NoteView>(notes: T[]): T[] {
  return notes.filter((n) => n.deletedAt === null);
}

export function sortByCreatedDesc<T extends NoteView>(notes: T[]): T[] {
  return [...notes].sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1));
}

export function splitPinned<T extends NoteView>(notes: T[]): { pinned: T[]; timeline: T[] } {
  const active = activeNotes(notes);
  return {
    pinned: sortByCreatedDesc(active.filter((n) => n.pinned)),
    timeline: sortByCreatedDesc(active.filter((n) => !n.pinned)),
  };
}

export function groupByDay<T extends NoteView>(notes: T[], now: number, presetSorted = false): DayGroup<T>[] {
  const sorted = presetSorted ? notes : sortByCreatedDesc(notes);
  const groups: DayGroup<T>[] = [];
  for (const note of sorted) {
    const key = dateKey(note.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.notes.push(note);
    else groups.push({ key, label: dayLabel(note.createdAt, now), folio: dayFolioOf(note.createdAt, now), notes: [note] });
  }
  return groups;
}

/** 正文字数：按可见纯文本去掉空白后的字符数（不计富文本标记与列表前缀，与侧栏「万字」口径一致） */
export function noteCharCount(content: string): number {
  const hit = charCountCache.get(content);
  if (hit !== undefined) return hit;
  const plain = richToPlain(content, { listMarkers: false }).replace(/\s+/gu, '');
  // 按码点数（与 [...plain].length 同口径）计数，不为整段正文分配数组
  let count = 0;
  for (let i = 0; i < plain.length; i += 1) {
    const code = plain.charCodeAt(i);
    const next = plain.charCodeAt(i + 1);
    if (code >= 0xd800 && code <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) i += 1;
    count += 1;
  }
  return memoPut(charCountCache, content, count);
}

/** 标签解析按正文缓存：同一张笔记的标签只在内容变化时重算（多张笔记共享同一正文也命中） */
export function cachedParseTags(content: string): TagRef[] {
  const hit = tagsCache.get(content);
  if (hit) return hit;
  return memoPut(tagsCache, content, parseTags(content));
}

/** 去重后的标签（按首次出现顺序，key 去重）；供计数、标签树、筛选等派生复用，避免每次新建 Set 去重 */
export function cachedUniqueTags(content: string): TagRef[] {
  const hit = uniqueTagsCache.get(content);
  if (hit) return hit;
  const raw = cachedParseTags(content);
  if (raw.length <= 1) return memoPut(uniqueTagsCache, content, raw);
  const seen = new Set<string>();
  const out: TagRef[] = [];
  for (const ref of raw) {
    if (seen.has(ref.key)) continue;
    seen.add(ref.key);
    out.push(ref);
  }
  return memoPut(uniqueTagsCache, content, out);
}

export function computeStats(notes: NoteView[]): { total: number; chars: number; days: number } {
  const active = activeNotes(notes);
  let chars = 0;
  const days = new Set<string>();
  for (const n of active) {
    chars += noteCharCount(n.content);
    days.add(dateKey(n.createdAt));
  }
  return { total: active.length, chars, days: days.size };
}

/** 侧栏字数展示：不足 1 万直接显示字数，避免出现「0.0 万字」 */
export function sideCharStat(chars: number): { value: string; unit: 'chars' | 'wan' } {
  return chars >= 10000 ? { value: (chars / 10000).toFixed(1), unit: 'wan' } : { value: String(chars), unit: 'chars' };
}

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

export function parseQuery(query: string): SearchFilters {
  return parseSearchQuery(query);
}

export interface SearchHit<T extends NoteView> {
  note: T;
  /** 相关度：命中词次数（越高越靠前），仅用于同一天内的稳定排序 */
  score: number;
}

export function searchNotes<T extends NoteView>(notes: T[], query: string): SearchHit<T>[] {
  const f = parseQuery(query);
  if (
    f.terms.length === 0 &&
    f.tag === null &&
    !f.hasImage &&
    !f.pinnedOnly &&
    f.after === null &&
    f.before === null
  ) {
    return [];
  }
  let pool = activeNotes(notes);
  if (f.tag) pool = filterByTag(pool, f.tag);
  if (f.hasImage) pool = pool.filter((n) => n.attachmentIds.length > 0);
  if (f.pinnedOnly) pool = pool.filter((n) => n.pinned);
  if (f.after !== null) {
    const after = f.after;
    pool = pool.filter((n) => startOfLocalDay(n.createdAt) >= after);
  }
  if (f.before !== null) {
    // f.before 是本地零点，上界取「次日零点」而不是 +24h，避免夏令时切换日边界偏移
    const nextDay = new Date(f.before);
    nextDay.setDate(nextDay.getDate() + 1);
    const before = nextDay.getTime();
    pool = pool.filter((n) => startOfLocalDay(n.createdAt) < before);
  }
  const normalizedTerms = f.terms.map(normalizeText);
  const regexes = f.terms.map((t) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu'));
  const hits: SearchHit<T>[] = [];
  for (const note of pool) {
    if (!matchesPostFilter(normalizeText(note.content), normalizedTerms)) continue;
    let score = 0;
    for (const re of regexes) score += note.content.match(re)?.length ?? 0;
    hits.push({ note, score });
  }
  return hits.sort(
    (a, b) => b.score - a.score || b.note.createdAt - a.note.createdAt || (a.note.id < b.note.id ? -1 : 1),
  );
}


export interface MonthBucket {
  key: string;
  label: string;
  count: number;
}

export function monthly(notes: NoteView[], now: number, months = 12): MonthBucket[] {
  const counts = new Map<string, number>();
  for (const n of activeNotes(notes)) {
    const d = new Date(n.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const out: MonthBucket[] = [];
  const base = new Date(now);
  base.setDate(1);
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    out.push({ key, label: `${d.getMonth() + 1}月`, count: counts.get(key) ?? 0 });
  }
  return out;
}

/** 每日回顾范围过滤（标签） */
export function filterReviewScope<T extends NoteView>(notes: T[], scopeTag: string | null): T[] {
  return scopeTag ? filterByTag(notes, scopeTag) : activeNotes(notes);
}

/** 从候选里随机取一条，尽量避开最近展示过的 20 条 */
export function pickRandom<T extends { id: string }>(items: T[], recent: string[], rnd: () => number = Math.random): T | null {
  if (items.length === 0) return null;
  const recentSet = new Set(recent.slice(-20));
  const fresh = items.filter((x) => !recentSet.has(x.id));
  const pool = fresh.length > 0 ? fresh : items;
  return pool[Math.floor(rnd() * pool.length)] ?? pool[0] ?? null;
}

export interface DataSummaryCounts {
  notes: number;
  trashed: number;
  attachments: number;
}

/** 设置 · 导入导出 / 缓存页的本机数据概况：未删除笔记、回收站笔记与引用的图片数 */
export function dataSummaryOf(notes: NoteView[]): DataSummaryCounts {
  let active = 0;
  let trashed = 0;
  let attachments = 0;
  for (const n of notes) {
    if (n.deletedAt === null) active += 1;
    else trashed += 1;
    attachments += n.attachmentIds.length;
  }
  return { notes: active, trashed, attachments };
}
