/**
 * 卡片联想（M7-01 / ADR-0015）：纯本地、确定性的「特征哈希向量 + 余弦相似度」。
 * 不下载也不调用任何模型，不发任何网络请求；同样的文字永远得到同样的向量与排序。
 * 后续若替换为本地小模型，只需替换 embedText 的实现与维度，接口与排序规则不变。
 */

/** 向量维度（特征哈希桶数）：256 足以区分几百张个人卡片，内存与耗时都很小 */
export const RELATED_DIM = 256;
/** 低于该余弦相似度不算「可能相关」 */
export const RELATED_MIN_SCORE = 0.12;
export const RELATED_DEFAULT_LIMIT = 3;

const CJK_RUN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+/g;
const WORD = /[a-z0-9]+/g;
const URL = /https?:\/\/\S+/g;

function fnv1a64(text: string): bigint {
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i += 1) {
    h ^= BigInt(text.charCodeAt(i));
    h = BigInt.asUintN(64, h * 0x100000001b3n);
  }
  return h;
}

/** 抽特征：英文/数字按词（≥2 字符），CJK 按连续片段的二元组（单字片段退化为单字）；链接整体忽略 */
function featuresOf(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  const bump = (f: string) => counts.set(f, (counts.get(f) ?? 0) + 1);
  const norm = text.normalize('NFKC').toLowerCase().replace(URL, ' ');
  for (const m of norm.matchAll(CJK_RUN)) {
    const run = m[0];
    if (run.length === 1) {
      bump(`c:${run}`);
    } else {
      for (let i = 0; i + 1 < run.length; i += 1) bump(`c:${run.slice(i, i + 2)}`);
    }
  }
  for (const m of norm.matchAll(WORD)) {
    const w = m[0];
    if (w.length >= 2) bump(`w:${w}`);
  }
  return counts;
}

/** 把一段文字编码为 L2 归一化的定长向量；空文本返回全零向量 */
export function embedText(text: string): Float32Array {
  const vec = new Float32Array(RELATED_DIM);
  for (const [feature, count] of featuresOf(text)) {
    const h = fnv1a64(feature);
    const bucket = Number(h % BigInt(RELATED_DIM));
    const sign = (h >> 63n) & 1n ? -1 : 1;
    // 次线性词频：同一特征出现多次略加权，但不会压垮其他特征
    vec[bucket] = (vec[bucket] ?? 0) + sign * (1 + Math.log(count));
  }
  let norm = 0;
  for (let i = 0; i < RELATED_DIM; i += 1) norm += (vec[i] ?? 0) * (vec[i] ?? 0);
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < RELATED_DIM; i += 1) vec[i] = (vec[i] ?? 0) / norm;
  }
  return vec;
}

/** 两个已归一化向量的余弦相似度（零向量与任何向量相似度为 0） */
export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < n; i += 1) dot += (a[i] ?? 0) * (b[i] ?? 0);
  return dot > 1 ? 1 : dot < -1 ? -1 : dot;
}

export interface RelatedCandidate {
  id: string;
  content: string;
  createdAt: number;
  deletedAt?: number | null;
}

export interface RelatedHit {
  id: string;
  score: number;
}

export interface RelatedOptions {
  limit?: number;
  minScore?: number;
  excludeIds?: readonly string[];
  /** 测试/缓存用：替换向量编码函数（默认 embedText） */
  embed?: (text: string) => Float32Array;
}

/**
 * 给 target 找出最相关的候选卡片（排除自己、回收站与 excludeIds）。
 * 排序：相似度降序 → createdAt 降序 → id 升序（保证同日同分也稳定、可复现）。
 */
export function relatedNotes(
  target: RelatedCandidate,
  candidates: readonly RelatedCandidate[],
  opts: RelatedOptions = {},
): RelatedHit[] {
  const limit = Math.max(0, opts.limit ?? RELATED_DEFAULT_LIMIT);
  const minScore = opts.minScore ?? RELATED_MIN_SCORE;
  const embed = opts.embed ?? embedText;
  const excluded = new Set(opts.excludeIds ?? []);
  if (limit === 0) return [];
  const targetVec = embed(target.content);
  let tvNorm = 0;
  for (let i = 0; i < targetVec.length; i += 1) tvNorm += (targetVec[i] ?? 0) * (targetVec[i] ?? 0);
  if (tvNorm === 0) return [];
  const hits: Array<RelatedHit & { createdAt: number }> = [];
  for (const c of candidates) {
    if (c.id === target.id || excluded.has(c.id) || (c.deletedAt ?? null) !== null) continue;
    const vec = embed(c.content);
    const score = cosineSimilarity(targetVec, vec);
    if (score >= minScore) hits.push({ id: c.id, score, createdAt: c.createdAt });
  }
  hits.sort((a, b) => b.score - a.score || b.createdAt - a.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return hits.slice(0, limit).map(({ id, score }) => ({ id, score }));
}
