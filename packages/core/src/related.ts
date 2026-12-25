/**
 * 卡片联想（M7-01 / ADR-0015 / ADR-0055）：纯本地、确定性的「混合信号特征哈希向量 + 余弦相似度」。
 * 不下载也不调用任何模型，不发任何网络请求；同样的文字永远得到同样的向量与排序。
 * 标签与书名是正文线索的放大器（提高权重而非凭空制造高分），虚词与英文停用词降权或剔除。
 */
import { parseTags } from './tags.ts';

/** 向量维度（特征哈希桶数）：2048 充分降低中文二元组碰撞，内存仍仅 8KB/条 */
export const RELATED_DIM = 2048;
/** 低于该余弦相似度不算「可能相关」 */
export const RELATED_MIN_SCORE = 0.12;
export const RELATED_DEFAULT_LIMIT = 3;

const CJK_RUN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+/g;
const CLUE_SEG = /[^\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaffa-zA-Z0-9]+/;
const WORD = /[a-z0-9]+/g;
const URL_RE = /https?:\/\/\S+/g;
const BOOK_TITLE = /《([^《》\n]{1,32})》/g;

/** 高频虚字：双虚字二元组直接丢弃，含一个虚字的二元组降权 */
const STOP_CHARS = new Set(
  '的了是在和与或就都也还很没有要会能这那个们我你他她它着过得地呢吗吧被把从到对为以因所但并且而'.split(''),
);
/** 常见虚词词组：不作为二元组特征，也不作为共同线索展示 */
const STOP_PHRASES = new Set([
  '这个', '那个', '一个', '什么', '怎么', '可以', '能够', '就是', '还是', '不是', '没有', '因为', '所以', '但是',
  '然后', '如果', '已经', '还有', '我们', '你们', '他们', '自己', '知道', '时候', '觉得', '现在', '这样', '那样',
]);
const EN_STOP = new Set([
  'the', 'and', 'for', 'with', 'this', 'that', 'from', 'are', 'was', 'were', 'have', 'has', 'had', 'not', 'but',
  'you', 'your', 'its', 'our', 'out', 'all', 'can', 'will', 'would', 'there', 'their', 'what', 'when', 'into', 'than',
]);

function fnv1a64(text: string): bigint {
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i += 1) {
    h ^= BigInt(text.charCodeAt(i));
    h = BigInt.asUintN(64, h * 0x100000001b3n);
  }
  return h;
}

/** 摘除 #标签 段（用换行替换保持断句），返回去标签正文与去重后的标签特征列表 */
function stripTags(text: string): { body: string; tags: string[] } {
  const tags = parseTags(text);
  const keys = [...new Set(tags.map((t) => t.key))];
  let body = text.normalize('NFKC');
  for (let i = tags.length - 1; i >= 0; i -= 1) {
    const t = tags[i]!;
    body = `${body.slice(0, t.start)}\n${body.slice(t.end)}`;
  }
  return { body: body.replace(URL_RE, ' '), tags: keys };
}

/** 把标签摘除后的正文拆为可比的特征权重表（特征权重线性叠加；标签与书名去重后只计一次） */
function featuresOf(text: string): Map<string, number> {
  const { body, tags } = stripTags(text);
  const weights = new Map<string, number>();
  const add = (feature: string, weight: number) => weights.set(feature, (weights.get(feature) ?? 0) + weight);

  for (const key of tags) {
    add(`t:${key}`, 1.1);
    const slash = key.indexOf('/');
    if (slash > 0) add(`tr:${key.slice(0, slash)}`, 0.5);
  }

  const seenBooks = new Set<string>();
  for (const m of body.matchAll(BOOK_TITLE)) {
    const title = (m[1] ?? '').trim().toLowerCase();
    if (title.length > 0 && !seenBooks.has(title)) {
      seenBooks.add(title);
      add(`b:${title}`, 1.6);
    }
  }

  const lower = body.toLowerCase();
  for (const m of lower.matchAll(CJK_RUN)) {
    const run = m[0];
    if (run.length === 1) {
      if (!STOP_CHARS.has(run)) add(`u:${run}`, 0.3);
      continue;
    }
    for (let i = 0; i + 1 < run.length; i += 1) {
      const bg = run.slice(i, i + 2);
      if (STOP_PHRASES.has(bg)) continue;
      const leftStop = STOP_CHARS.has(bg[0]!);
      const rightStop = STOP_CHARS.has(bg[1]!);
      if (leftStop && rightStop) continue;
      add(`c:${bg}`, leftStop || rightStop ? 0.42 : 1);
    }
  }

  for (const m of lower.matchAll(WORD)) {
    const w = m[0];
    if (w.length >= 2 && !EN_STOP.has(w)) add(`w:${w}`, 1.1);
  }
  return weights;
}

/** 把一段文字编码为 L2 归一化的定长向量；空文本或纯虚词文本返回全零向量 */
export function embedText(text: string): Float32Array {
  const vec = new Float32Array(RELATED_DIM);
  for (const [feature, weight] of featuresOf(text)) {
    const h = fnv1a64(feature);
    const bucket = Number(h % BigInt(RELATED_DIM));
    const sign = (h >> 63n) & 1n ? -1 : 1;
    vec[bucket] = (vec[bucket] ?? 0) + sign * weight;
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

function hasOverlapFragment(a: string, b: string): boolean {
  if (b.includes(a) || a.includes(b)) return true;
  for (let i = 0; i + 2 <= a.length; i += 1) {
    if (b.includes(a.slice(i, i + 2))) return true;
  }
  return false;
}

/**
 * 可解释共同线索（ADR-0055）：两段文本在正文（不含标签与链接）里的极大公共连续词组，
 * 以及公共英文词；剔除纯虚词组合、被更长线索包含的碎片和高度重叠项，按长度优先稳定排序。
 * 只代表字面相近，不冒充语义理解。
 */
export function sharedClues(a: string, b: string, limit = 3): string[] {
  if (limit <= 0) return [];
  const bodyA = stripTags(a).body.toLowerCase();
  const bodyB = stripTags(b).body.toLowerCase();
  const segsA = bodyA.split(CLUE_SEG).filter(Boolean);
  const segsB = bodyB.split(CLUE_SEG).filter(Boolean);
  const wordsB = new Set(bodyB.match(WORD) ?? []);

  const found = new Set<string>();
  const addSub = (sub: string) => {
    if (sub.length < 2 || sub.length > 12 || STOP_PHRASES.has(sub)) return;
    let nonStop = 0;
    for (const ch of sub) if (!STOP_CHARS.has(ch)) nonStop += 1;
    if (nonStop === 0) return;
    found.add(sub);
  };

  for (const sa of segsA) {
    for (const sb of segsB) {
      for (let i = 0; i < sa.length; i += 1) {
        for (let len = Math.min(12, sa.length - i); len >= 2; len -= 1) {
          const sub = sa.slice(i, i + len);
          if (sb.includes(sub)) addSub(sub);
        }
      }
    }
  }
  for (const w of bodyA.match(WORD) ?? []) {
    if (w.length >= 2 && !EN_STOP.has(w) && wordsB.has(w)) found.add(w);
  }

  const maximal = [...found]
    .filter((s, _i, all) => !all.some((other) => other.length > s.length && other.includes(s)))
    .sort((x, y) => y.length - x.length || (x < y ? -1 : x > y ? 1 : 0));

  const picked: string[] = [];
  for (const item of maximal) {
    if (picked.some((prev) => hasOverlapFragment(prev, item))) continue;
    picked.push(item);
    if (picked.length >= limit) break;
  }
  return picked;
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
