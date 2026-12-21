/** 标签页视图偏好与纯逻辑：排序方式、笔记来源筛选与设备本地记忆。无 DOM 依赖，存储可注入。 */
import { isValidTagName, parseTags, tagNameKey } from '@note/core';
import { appendTagIfMissing, dateKey, dayFolioOf, dayLabel, type DayGroup, type NoteView } from '../notes/view.ts';

export type TagSort = 'created-desc' | 'created-asc' | 'updated-desc' | 'updated-asc';
/** 笔记来源：全部（本标签与子标签）、仅本标签、仅子标签 */
export type TagSource = 'all' | 'self' | 'children';

export interface TagViewPrefs {
  sort: TagSort;
  source: TagSource;
}

export const TAG_SORTS: readonly TagSort[] = ['created-desc', 'created-asc', 'updated-desc', 'updated-asc'];
export const TAG_SOURCES: readonly TagSource[] = ['all', 'self', 'children'];
export const DEFAULT_TAG_VIEW_PREFS: TagViewPrefs = { sort: 'created-desc', source: 'all' };
export const TAG_VIEW_PREFS_KEY = 'note.tagView.prefs';

interface PrefsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): PrefsStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function isSort(v: unknown): v is TagSort {
  return typeof v === 'string' && (TAG_SORTS as readonly string[]).includes(v);
}

function isSource(v: unknown): v is TagSource {
  return typeof v === 'string' && (TAG_SOURCES as readonly string[]).includes(v);
}

/** 单条标签页偏好规范化：未知值回退默认（创建时间从新到旧 / 全部） */
export function normalizeTagViewPrefs(raw: unknown): TagViewPrefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_TAG_VIEW_PREFS };
  const rec = raw as Record<string, unknown>;
  return {
    sort: isSort(rec.sort) ? rec.sort : DEFAULT_TAG_VIEW_PREFS.sort,
    source: isSource(rec.source) ? rec.source : DEFAULT_TAG_VIEW_PREFS.source,
  };
}

function readMap(storage: PrefsStorage | null): Record<string, unknown> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(TAG_VIEW_PREFS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function readTagViewPrefs(tagKey: string, storage: PrefsStorage | null = defaultStorage()): TagViewPrefs {
  const map = readMap(storage);
  return normalizeTagViewPrefs(map[tagNameKey(tagKey)]);
}

export function writeTagViewPrefs(
  tagKey: string,
  prefs: TagViewPrefs,
  storage: PrefsStorage | null = defaultStorage(),
): void {
  const key = tagNameKey(tagKey);
  if (!key || !storage) return;
  const map = readMap(storage);
  map[key] = normalizeTagViewPrefs(prefs);
  try {
    storage.setItem(TAG_VIEW_PREFS_KEY, JSON.stringify(map));
  } catch {
    // 配额不足时忽略偏好持久化
  }
}

function compareId(a: NoteView, b: NoteView): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** 卡片参与排序的时间：编辑时间排序取 updatedAt（缺省回退 createdAt） */
export function noteSortTime(note: NoteView, sort: TagSort): number {
  return sort.startsWith('updated') ? (note.updatedAt ?? note.createdAt) : note.createdAt;
}

/** 按标签页排序方式排卡片（不修改入参） */
export function sortTagNotes<T extends NoteView>(notes: T[], sort: TagSort): T[] {
  return [...notes].sort((a, b) => {
    if (sort === 'created-desc') return b.createdAt - a.createdAt || compareId(a, b);
    if (sort === 'created-asc') return a.createdAt - b.createdAt || compareId(a, b);
    const ta = noteSortTime(a, sort);
    const tb = noteSortTime(b, sort);
    const diff = ta !== tb ? tb - ta : b.createdAt - a.createdAt;
    return (sort === 'updated-desc' ? diff : -diff) || compareId(a, b);
  });
}

/** 置顶 / 时间线分离，各段按当前排序方式排列；排除回收站 */
export function splitPinnedBySort<T extends NoteView>(notes: T[], sort: TagSort): { pinned: T[]; timeline: T[] } {
  const active = notes.filter((n) => n.deletedAt === null);
  return {
    pinned: sortTagNotes(active.filter((n) => n.pinned), sort),
    timeline: sortTagNotes(active.filter((n) => !n.pinned), sort),
  };
}

/** 按排序后的时间戳分组：创建时间排序按创建日，编辑时间排序按最后编辑日，避免同日卡片被拆开 */
export function groupNotesBySort<T extends NoteView>(sorted: T[], now: number, sort: TagSort): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const note of sorted) {
    const ts = noteSortTime(note, sort);
    const key = dateKey(ts);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.notes.push(note);
    else groups.push({ key, label: dayLabel(ts, now), folio: dayFolioOf(ts, now), notes: [note] });
  }
  return groups;
}

/** 笔记来源筛选：all 含自身与子标签；self 仅精确贴标签；children 仅子标签 */
export function filterNotesBySource<T extends NoteView>(notes: T[], tagKey: string, source: TagSource): T[] {
  const key = tagNameKey(tagKey);
  return notes.filter((n) => {
    if (n.deletedAt !== null) return false;
    return parseTags(n.content).some((t) => {
      if (source === 'self') return t.key === key;
      if (source === 'children') return t.key.startsWith(`${key}/`);
      return t.key === key || t.key.startsWith(`${key}/`);
    });
  });
}
export interface TagAddChange {
  id: string;
  before: string;
  after: string;
}

/** 批量添加标签的纯计划：标签名非法返回空；已带该标签（或子标签）的卡片跳过，不产生无意义编辑 */
export function planAddTag(notes: ReadonlyArray<{ id: string; content: string }>, tagNameInput: string): TagAddChange[] {
  const name = tagNameInput.trim().replace(/^#+/u, '').trim();
  if (!isValidTagName(name)) return [];
  const key = tagNameKey(name);
  const changes: TagAddChange[] = [];
  for (const n of notes) {
    if (parseTags(n.content).some((t) => t.key === key || t.key.startsWith(`${key}/`))) continue;
    const after = appendTagIfMissing(n.content, name);
    if (after !== n.content.trim()) changes.push({ id: n.id, before: n.content, after });
  }
  return changes;
}
