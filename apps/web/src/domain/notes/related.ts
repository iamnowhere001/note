/** 笔记联想（M7-01 / ADR-0015 / ADR-0055）：在 core 的纯函数之上加一层「按内容缓存向量」与当前笔记池；全部在本机计算 */
import { embedText, relatedNotes, sharedClues, type RelatedCandidate, type RelatedHit, type RelatedOptions } from '@note/core';
import { splitCardTags } from './view.ts';

/** 向量缓存上限：2048 维单条约 8KB，600 条约 4.8MB；超过后整体清空（防止长会话内存无限增长） */
export const RELATED_CACHE_LIMIT = 600;
/** 相关笔记弹窗一次最多列出几张（比笔记内联列表更宽裕，给右栏一列可翻阅的联想） */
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

/** 给 target 找相关笔记（用缓存向量；语义与 core.relatedNotes 相同） */
export function findRelated(
  target: RelatedCandidate,
  candidates: readonly RelatedCandidate[],
  opts: Omit<RelatedOptions, 'embed'> = {},
): RelatedHit[] {
  return relatedNotes(target, candidates, { ...opts, embed: cachedEmbed });
}

let pool: readonly RelatedCandidate[] = [];

/** 由 App 在笔记列表变化时写入；笔记点「想起另一条」时按需读取，不做后台预热 */
export function setRelatedPool(notes: readonly RelatedCandidate[]): void {
  pool = notes;
}

export function getRelatedPool(): readonly RelatedCandidate[] {
  return pool;
}

/**
 * 展示用相关度百分比（不改排序用的原始余弦 score，ADR-0055）：
 * 词面余弦多集中在 0.12–0.78，单调映射到 18–96（完全相同为 100、非正值与非法值为 0），避免低分数字误导。
 */
export function relatedPercent(score: number): number {
  if (!Number.isFinite(score) || score <= 0) return 0;
  if (score >= 1) return 100;
  const t = Math.min(1, Math.max(0, (score - 0.12) / (0.78 - 0.12)));
  return Math.round(18 + 78 * Math.pow(t, 0.9));
}

/** 两张笔记共同拥有的标签 key（去重保序） */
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
  /** 正文里共同的极大连续词组线索（最多 3 条，仅字面重合，供用户核查为什么想起它） */
  clues: string[];
}

/** 相关笔记弹窗与设置示例共用：在 findRelated 之上带上展示百分比、共同标签与共同词线索，默认最多 8 张 */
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
        clues: sharedClues(target.content, c.content, 3),
      },
    ];
  });
}
