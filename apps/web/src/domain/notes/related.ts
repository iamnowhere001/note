/** 卡片联想（M7-01 / ADR-0015）：在 core 的纯函数之上加一层「按内容缓存向量」与当前卡片池；全部在本机计算 */
import { embedText, relatedNotes, type RelatedCandidate, type RelatedHit, type RelatedOptions } from '@note/core';
import { splitCardTags } from './view.ts';

/** 向量缓存上限：超过后整体清空（个人卡片量级下很少触发，防止长会话内存无限增长） */
export const RELATED_CACHE_LIMIT = 1000;
/** 相关笔记弹窗一次最多列出几张（比卡片内联列表更宽裕，给右栏一列可翻阅的联想） */
export const RELATED_DIALOG_LIMIT = 8;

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

/** 相关度百分比：余弦相似度（0–1）×100 四舍五入；非法值按 0 */
export function relatedPercent(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.round(Math.min(1, Math.max(0, score)) * 100);
}

/** 两张卡片共同拥有的标签 key（去重保序） */
export function sharedTagKeys(a: string, b: string): string[] {
  const right = new Set(splitCardTags(b).tags.map((t) => t.key));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of splitCardTags(a).tags) {
    if (!right.has(t.key) || seen.has(t.key)) continue;
    seen.add(t.key);
    out.push(t.key);
  }
  return out;
}

export interface RelatedMatch {
  id: string;
  content: string;
  createdAt: number;
  score: number;
  percent: number;
  sharedTags: string[];
}

/** 相关笔记弹窗用：在 findRelated 之上带上相关度百分比与共同标签，默认最多 8 张 */
export function findRelatedMatches(
  target: RelatedCandidate,
  candidates: readonly RelatedCandidate[],
  opts: Omit<RelatedOptions, 'embed'> = {},
): RelatedMatch[] {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  return findRelated(target, candidates, { limit: RELATED_DIALOG_LIMIT, ...opts }).flatMap((hit) => {
    const c = byId.get(hit.id);
    if (!c) return [];
    return [
      {
        id: c.id,
        content: c.content,
        createdAt: c.createdAt,
        score: hit.score,
        percent: relatedPercent(hit.score),
        sharedTags: sharedTagKeys(target.content, c.content),
      },
    ];
  });
}
