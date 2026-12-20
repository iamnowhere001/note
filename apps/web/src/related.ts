/** 卡片联想（M7-01 / ADR-0015）：在 core 的纯函数之上加一层「按内容缓存向量」与当前卡片池；全部在本机计算 */
import { embedText, relatedNotes, type RelatedCandidate, type RelatedHit, type RelatedOptions } from '@note/core';

/** 向量缓存上限：超过后整体清空（个人卡片量级下很少触发，防止长会话内存无限增长） */
export const RELATED_CACHE_LIMIT = 1000;

const cache = new Map<string, Float32Array>();

/** 按正文缓存向量：同一段文字只算一次；返回的 Float32Array 请勿修改 */
export function cachedEmbed(text: string): Float32Array {
  const hit = cache.get(text);
  if (hit) return hit;
  const vec = embedText(text);
  if (cache.size >= RELATED_CACHE_LIMIT) cache.clear();
  cache.set(text, vec);
  return vec;
}

export function clearRelatedCache(): void {
  cache.clear();
}

/** 给 target 找相关卡片（用缓存向量；语义与 core.relatedNotes 相同） */
export function findRelated(
  target: RelatedCandidate,
  candidates: readonly RelatedCandidate[],
  opts: Omit<RelatedOptions, 'embed'> = {},
): RelatedHit[] {
  return relatedNotes(target, candidates, { ...opts, embed: cachedEmbed });
}

let pool: readonly RelatedCandidate[] = [];

/** 由 App 在卡片列表变化时写入；卡片点「想起另一张」时按需读取，不做后台预热 */
export function setRelatedPool(notes: readonly RelatedCandidate[]): void {
  pool = notes;
}

export function getRelatedPool(): readonly RelatedCandidate[] {
  return pool;
}
