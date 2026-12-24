/** 标签重命名 / 合并的纯逻辑（v3.0 §3.9）：先在本地预览受影响笔记，再作为普通编辑分批改写。 */
import { isValidTagName, parseTags, renameTag, tagNameKey } from '@note/core';

export interface TagRenameChange {
  id: string;
  before: string;
  after: string;
}

export interface TagRenamePlan {
  fromKey: string;
  toName: string;
  /** 目标标签已存在（合并语义） */
  mergeIntoExisting: boolean;
  changes: TagRenameChange[];
}

export type TagRenameResult =
  | { ok: true; plan: TagRenamePlan }
  | { ok: false; error: 'empty' | 'invalid' | 'same' };

export function normalizeTagTarget(input: string): string {
  return input.trim().replace(/^#+/u, '').trim();
}

/** 输入台顶部可编辑标签：规范化后校验标签名（空输入单独报错，便于界面区分「清空」与「非法」） */
export function parseComposerTagInput(
  input: string,
): { ok: true; name: string } | { ok: false; error: 'empty' | 'invalid' } {
  const name = normalizeTagTarget(input);
  if (name.length === 0) return { ok: false, error: 'empty' };
  if (!isValidTagName(name)) return { ok: false, error: 'invalid' };
  return { ok: true, name };
}

export function planTagRename(
  notes: ReadonlyArray<{ id: string; content: string }>,
  fromKey: string,
  targetInput: string,
): TagRenameResult {
  const toName = normalizeTagTarget(targetInput);
  if (toName.length === 0) return { ok: false, error: 'empty' };
  if (!isValidTagName(toName)) return { ok: false, error: 'invalid' };
  const sourceKey = tagNameKey(fromKey);
  const targetKey = tagNameKey(toName);
  if (sourceKey === targetKey) return { ok: false, error: 'same' };

  const changes: TagRenameChange[] = [];
  let mergeIntoExisting = false;
  for (const note of notes) {
    const tags = parseTags(note.content);
    if (tags.some((t) => t.key === targetKey)) mergeIntoExisting = true;
    if (!tags.some((t) => t.key === sourceKey)) continue;
    const after = renameTag(note.content, sourceKey, toName);
    if (after !== note.content) changes.push({ id: note.id, before: note.content, after });
  }
  return { ok: true, plan: { fromKey: sourceKey, toName, mergeIntoExisting, changes } };
}
