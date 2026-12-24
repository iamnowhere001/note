/** 批注缓存键与边线索摘要（R6 从 annotation.ts 拆出）：纯函数、无存储副作用。 */
import type { AnnotationInput } from './annotation.ts';

export const ANNOTATION_CACHE_PREFIX = 'note.annot.v2.';
/** 对读批注独立命名空间：不覆盖单卡批注，仍以 ANNOTATION_CACHE_PREFIX 开头（计入 100 条上限、可被设置页清除） */
export const ANNOTATION_PAIR_CACHE_PREFIX = `${ANNOTATION_CACHE_PREFIX}pair.`;

/** FNV-1a 32 位：缓存键与确定性计算共用（零依赖） */
export function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 缓存键：笔记 id + 当前正文哈希；提示词版本写在缓存前缀里（v2）。cue 为漫步边线索（R6），非空时追加哈希避免同一张卡不同来路串批注 */
export function annotationCacheKey(noteId: string, content: string, cue = ''): string {
  const base = `${ANNOTATION_CACHE_PREFIX}${noteId}.${hashText(content).toString(36)}`;
  const clean = cue.trim();
  return clean.length > 0 ? `${base}.${hashText(clean).toString(36)}` : base;
}

/** 输入里的边线索摘要（标签在前、线索词在后）；没有时返回空串 */
export function annotationEdgeCue(input: AnnotationInput): string {
  const tags = (input.sharedTags ?? []).map((t) => t.trim()).filter((t) => t.length > 0);
  const clues = (input.sharedClues ?? []).map((c) => c.trim()).filter((c) => c.length > 0);
  return [...tags, ...clues].join('|');
}

/** 对读缓存键：本卡 id + 相关卡 id + 两卡正文哈希；同一对卡换正文即失配，换相关卡互不影响 */
export function pairAnnotationCacheKey(
  noteId: string,
  content: string,
  pairNoteId: string,
  pairContent: string,
): string {
  return `${ANNOTATION_PAIR_CACHE_PREFIX}${noteId}.${pairNoteId}.${hashText(`${content}\n${pairContent}`).toString(36)}`;
}

/** 是否是对读批注输入（相关卡 id + 非空正文，且不能是同一张卡） */
export function isPairAnnotationInput(input: AnnotationInput): boolean {
  const pairId = typeof input.pairNoteId === 'string' ? input.pairNoteId.trim() : '';
  const pairContent = typeof input.pairContent === 'string' ? input.pairContent.trim() : '';
  return pairId.length > 0 && pairContent.length > 0 && pairId !== input.noteId;
}

/** 当前输入对应的缓存键（单卡或对读） */
export function annotationKeyFor(input: AnnotationInput): string {
  if (isPairAnnotationInput(input)) {
    return pairAnnotationCacheKey(input.noteId, input.content, input.pairNoteId ?? '', input.pairContent ?? '');
  }
  return annotationCacheKey(input.noteId, input.content, annotationEdgeCue(input));
}

