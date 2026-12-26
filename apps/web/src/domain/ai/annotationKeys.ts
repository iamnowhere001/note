/** 批注缓存键与边线索摘要（R6 从 annotation.ts 拆出）：纯函数、无存储副作用。
 *  M104-05：缓存升级 v3，键里带视角（lens）；旧 v2 不再读取但保留可清（note.annot. 前缀）。 */
import type { AnnotationInput } from './annotation.ts';
import { hashText } from '../common/text.ts';

export { hashText };

/** 批注视角（M104-05）：默认提问；盲点 / 行动 / 连接各自独立提示词段与缓存槽位 */
export type AnnotationLens = 'ask' | 'blindspot' | 'action' | 'connect';
export const ANNOTATION_LENSES: readonly AnnotationLens[] = ['ask', 'blindspot', 'action', 'connect'];

export function isAnnotationLens(value: unknown): value is AnnotationLens {
  return typeof value === 'string' && (ANNOTATION_LENSES as readonly string[]).includes(value);
}

export const ANNOTATION_CACHE_PREFIX = 'note.annot.v3.';
/** 对读批注独立命名空间：不覆盖单卡批注，仍以 ANNOTATION_CACHE_PREFIX 开头（计入 100 条上限、可被设置页清除） */
export const ANNOTATION_PAIR_CACHE_PREFIX = `${ANNOTATION_CACHE_PREFIX}pair.`;

/** 单卡槽位前缀：笔记 id + 视角 + 边线索标记（无线索为 0）；同槽位换正文只清旧正文，不串其它来路或其它视角 */
export function annotationSlotPrefix(noteId: string, cue = '', lens: AnnotationLens = 'ask'): string {
  const clean = cue.trim();
  const cueToken = clean.length > 0 ? hashText(clean).toString(36) : '0';
  return `${ANNOTATION_CACHE_PREFIX}${noteId}.${lens}.${cueToken}.`;
}

/** 单卡缓存键：槽位前缀 + 当前正文哈希；cue 为漫步边线索（R6），非空时进槽位避免同一张卡不同来路串批注 */
export function annotationCacheKey(noteId: string, content: string, cue = '', lens: AnnotationLens = 'ask'): string {
  return `${annotationSlotPrefix(noteId, cue, lens)}${hashText(content).toString(36)}`;
}

/** 输入里的边线索摘要（标签在前、线索词在后）；没有时返回空串 */
export function annotationEdgeCue(input: AnnotationInput): string {
  const tags = (input.sharedTags ?? []).map((t) => t.trim()).filter((t) => t.length > 0);
  const clues = (input.sharedClues ?? []).map((c) => c.trim()).filter((c) => c.length > 0);
  return [...tags, ...clues].join('|');
}

/** 输入的有效视角：对读忽略视角固定按 ask（对读另有独立提示词），单卡缺省 / 非法回落 ask */
export function annotationLensOf(input: AnnotationInput): AnnotationLens {
  if (isPairAnnotationInput(input)) return 'ask';
  return isAnnotationLens(input.lens) ? input.lens : 'ask';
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

/** 当前输入对应的缓存键（单卡含视角；对读走独立命名空间） */
export function annotationKeyFor(input: AnnotationInput): string {
  if (isPairAnnotationInput(input)) {
    return pairAnnotationCacheKey(input.noteId, input.content, input.pairNoteId ?? '', input.pairContent ?? '');
  }
  return annotationCacheKey(input.noteId, input.content, annotationEdgeCue(input), annotationLensOf(input));
}
