/** 「全部笔记」侧栏分类筛选：无标签 / 有图片 / 有链接（纯函数，可单测） */
import { parseTags } from '@note/core';
import { activeNotes, type NoteView } from './view.ts';

/** 分类键：路由 `#/category/<key>` 与侧栏子项共用 */
export type NoteCategory = 'untagged' | 'has-image' | 'has-link';

export const NOTE_CATEGORIES: readonly NoteCategory[] = ['untagged', 'has-image', 'has-link'];

const LINK_RE = /https?:\/\/\S+/i;

export function isNoteCategory(value: string): value is NoteCategory {
  return (NOTE_CATEGORIES as readonly string[]).includes(value);
}

/** 正文是否含链接（http:// 或 https:// 开头的连续非空白文本） */
export function hasLink(content: string): boolean {
  return LINK_RE.test(content);
}

export function noteMatchesCategory(note: NoteView, category: NoteCategory): boolean {
  switch (category) {
    case 'untagged':
      return parseTags(note.content).length === 0;
    case 'has-image':
      return note.attachmentIds.length > 0;
    case 'has-link':
      return hasLink(note.content);
  }
}

/** 按分类筛选未删除的笔记；`null` 表示不筛选（原样返回） */
export function filterByCategory<T extends NoteView>(notes: T[], category: NoteCategory | null): T[] {
  if (category === null) return notes;
  return activeNotes(notes).filter((n) => noteMatchesCategory(n, category));
}