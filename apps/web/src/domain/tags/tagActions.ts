/** 标签移动 / 删除的批量改写计划：只产出预览，不改本地库；确认后由调用方作为普通编辑落盘。 */
import { isValidTagName, parseTags, rewriteTags, tagNameKey } from '@note/core';

export interface TagChange {
  id: string;
  before: string;
  after: string;
}

export interface TagMovePlan {
  fromKey: string;
  /** 移动后的完整 key */
  toKey: string;
  /** 移动后的显示名（保留原写法与目标父级写法） */
  toName: string;
  changes: TagChange[];
  /** 被改写的不同标签数（含子孙） */
  movedTagCount: number;
  /** 目标位置已存在同名标签（按合并处理） */
  mergeIntoExisting: boolean;
}

export type TagMoveError = 'same' | 'cycle' | 'invalid';
export type TagMoveResult = { ok: true; plan: TagMovePlan } | { ok: false; error: TagMoveError };

interface NoteLike {
  id: string;
  content: string;
  /** 回收站中的卡片不参与批量改写/删除计划 */
  deletedAt?: number | null;
}

function isTrashed(note: NoteLike): boolean {
  return typeof note.deletedAt === 'number' && note.deletedAt > 0;
}

function normalizeKey(input: string): string {
  return tagNameKey(input.trim().replace(/^#+/u, '').replace(/\/+$/u, ''));
}

/** 从卡片正文里找某标签首次出现的显示写法：精确或作为子孙前缀均可 */
function displayTagName(notes: ReadonlyArray<NoteLike>, key: string): string | null {
  const depth = key.split('/').length;
  for (const note of notes) {
    for (const t of parseTags(note.content)) {
      if (t.key === key) return t.name;
      if (t.key.startsWith(`${key}/`)) return t.name.split('/').slice(0, depth).join('/');
    }
  }
  return null;
}

/** 把标签（含子孙）移动到 destParent 下；destParent 为 null 表示移到顶层 */
export function planTagMove(
  notes: ReadonlyArray<NoteLike>,
  fromKey: string,
  destParent: string | null,
): TagMoveResult {
  const sourceKey = normalizeKey(fromKey);
  const parentKey = normalizeKey(destParent ?? '');
  const segs = sourceKey.split('/');
  const lastSeg = segs.at(-1) ?? '';
  const currentParent = segs.slice(0, -1).join('/');
  if (parentKey === currentParent) return { ok: false, error: 'same' };
  if (parentKey === sourceKey || parentKey.startsWith(`${sourceKey}/`)) return { ok: false, error: 'cycle' };

  const toKey = parentKey ? `${parentKey}/${lastSeg}` : lastSeg;
  if (toKey === sourceKey) return { ok: false, error: 'same' };

  const sourceDisplay = displayTagName(notes, sourceKey) ?? sourceKey;
  const lastDisplay = sourceDisplay.split('/').at(-1) ?? lastSeg;
  const parentDisplay = parentKey ? (displayTagName(notes, parentKey) ?? parentKey) : '';
  const toName = parentDisplay ? `${parentDisplay}/${lastDisplay}` : lastDisplay;

  const changes: TagChange[] = [];
  const movedKeys = new Set<string>();
  let mergeIntoExisting = false;

  for (const note of notes) {
    const tags = parseTags(note.content);
    if (tags.length === 0) continue;
    const mapping = new Map<string, string>();
    for (const tag of tags) {
      if (tag.key !== sourceKey && !tag.key.startsWith(`${sourceKey}/`)) {
        if (tag.key === toKey || tag.key.startsWith(`${toKey}/`)) mergeIntoExisting = true;
        continue;
      }
      const nextName =
        tag.key === sourceKey
          ? toName
          : `${toName}/${tag.name.split('/').slice(segs.length).join('/')}`;
      if (!isValidTagName(nextName)) return { ok: false, error: 'invalid' };
      mapping.set(tag.key, nextName);
      movedKeys.add(tag.key);
    }
    if (mapping.size === 0) continue;
    const after = rewriteTags(note.content, (tag) => mapping.get(tag.key) ?? tag.name);
    if (after !== note.content) changes.push({ id: note.id, before: note.content, after });
  }

  return {
    ok: true,
    plan: { fromKey: sourceKey, toKey, toName, changes, movedTagCount: movedKeys.size, mergeIntoExisting },
  };
}

export interface TagDeletePlan {
  key: string;
  includeChildren: boolean;
  changes: TagChange[];
  /** 删除标签后正文变空的卡片数 */
  emptied: number;
  /** 被删除的不同标签数 */
  removedTagCount: number;
}

/** 从所有卡片正文中移除标签（可选含子标签） */
export function planTagDelete(
  notes: ReadonlyArray<NoteLike>,
  key: string,
  includeChildren: boolean,
): TagDeletePlan {
  const target = normalizeKey(key);
  const changes: TagChange[] = [];
  const removedKeys = new Set<string>();
  let emptied = 0;
  for (const note of notes) {
    if (isTrashed(note)) continue;
    const tags = parseTags(note.content);
    const matched = tags.filter((t) => t.key === target || (includeChildren && t.key.startsWith(`${target}/`)));
    if (matched.length === 0) continue;
    for (const t of matched) removedKeys.add(t.key);
    const after = rewriteTags(note.content, (tag) =>
      tag.key === target || (includeChildren && tag.key.startsWith(`${target}/`)) ? null : tag.name,
    );
    if (after === note.content) continue;
    if (after.trim().length === 0 && note.content.trim().length > 0) emptied += 1;
    changes.push({ id: note.id, before: note.content, after });
  }
  return { key: target, includeChildren, changes, emptied, removedTagCount: removedKeys.size };
}

export interface TagDeleteNotesPlan {
  key: string;
  includeChildren: boolean;
  /** 要移入回收站的未删除卡片 id */
  noteIds: string[];
  /** 被删除的不同标签数（含子孙） */
  removedTagCount: number;
}

/** 选中包含该标签（可选含子标签）的未删除卡片，用于「删除标签和笔记」 */
export function planTagDeleteNotes(
  notes: ReadonlyArray<NoteLike>,
  key: string,
  includeChildren: boolean,
): TagDeleteNotesPlan {
  const target = normalizeKey(key);
  const noteIds: string[] = [];
  const removedKeys = new Set<string>();
  for (const note of notes) {
    if (isTrashed(note)) continue;
    const matched = parseTags(note.content).filter(
      (t) => t.key === target || (includeChildren && t.key.startsWith(`${target}/`)),
    );
    if (matched.length === 0) continue;
    noteIds.push(note.id);
    for (const t of matched) removedKeys.add(t.key);
  }
  return { key: target, includeChildren, noteIds, removedTagCount: removedKeys.size };
}
