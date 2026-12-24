/**
 * 随机漫步（M41-01 / ADR-0027）：循迹 / 随缘双步法的纯函数。
 * 相关度复用 core 的本地特征向量（与「想起另一张」同一把尺）；线索词与小结全部本机确定性计算，不联网。
 */
import { parseTags, RELATED_MIN_SCORE } from '@note/core';
import type { NoteView } from '../notes/view.ts';
import { pickRandom, splitCardTags } from '../notes/view.ts';
import { findRelated } from '../notes/related.ts';
import { richToPlain } from '../rich/richText.ts';

export type WalkMode = 'trace' | 'drift';
export type WalkVia = 'start' | 'drift' | 'trace';

export const WALK_MODES: readonly WalkMode[] = ['trace', 'drift'];
/** 每一步最多展示几条候选线索 */
export const WALK_CANDIDATE_LIMIT = 3;
/** 相关度（百分比）与线索词上限 */
export const WALK_CLUE_LIMIT = 3;
const WALK_CLUE_MAX_LEN = 8;
const WALK_SHARED_TAG_LIMIT = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface WalkStep {
  noteId: string;
  via: WalkVia;
  /** 循迹步：从哪张笔记走来；起点与随缘步为 null */
  fromId: string | null;
  /** 循迹步：与上一张的余弦相似度（0–1） */
  score: number | null;
  sharedTags: string[];
  clues: string[];
}

export interface WalkCandidate {
  id: string;
  score: number;
  percent: number;
  sharedTags: string[];
  clues: string[];
}

export interface WalkCandidateOptions {
  /** 已走过的笔记（不再进入候选） */
  excludeIds?: readonly string[];
  /** 当前笔记已走过的边的目标（回退后再走时不走回头路） */
  excludeEdgeTargets?: readonly string[];
  limit?: number;
  minScore?: number;
}

export interface WalkTagCount {
  key: string;
  name: string;
  count: number;
}

export interface WalkSummary {
  steps: number;
  /** 最早一张写于多少天前；空足迹为 0 */
  oldestDays: number;
  /** 途经标签（每张去重，按次数倒序、名称升序） */
  tags: WalkTagCount[];
}

/* ---------- 线索抽取 ---------- */

const CJK_RUN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+/g;
const URL = /https?:\/\/\S+/g;
const WORD = /[a-z0-9]{2,}/g;
const TRAILING_PARTICLES = /[的了着吗呢吧啊呀嘛]+$/u;

/** 不当作线索的英文高频词（空格分隔，避免与 import 守卫误匹配） */
const STOP_WORDS = new Set(
  `the and for with this that from are was were not but you have has had its can will would should could they them
  there here what when where which who how why all any one two out our your his her she him too very just also into
  over than then now new old get got use used using about more most some such only other like make made does did
  done been being because while after before between through during without within again once both each few many
  much own same so if or as at by in of on to up it is be do no my me we us an a`.split(/\s+/),
);

/** 不当作线索的中文虚词短语（含常见双字虚词） */
const STOP_PHRASES = new Set([
  '我们', '你们', '他们', '这个', '那个', '这些', '那些', '就是', '不是', '可以', '没有', '什么', '因为', '所以',
  '如果', '但是', '然后', '还是', '已经', '现在', '时候', '东西', '事情', '问题', '感觉', '觉得', '知道', '发现',
  '其实', '可能', '应该', '需要', '今天', '昨天', '明天', '自己', '这样', '那样', '比较', '非常', '一直', '开始',
  '结束', '同时', '或者', '以及', '之后', '之前', '以后', '以前', '起来', '出来', '下来', '一些', '一点', '一下',
  '一种', '一样', '不要', '不能', '不会', '只是', '只有', '还有', '而且', '并且', '虽然', '不过', '当然', '真的',
  '一个', '的时候', '的话', '为什么', '怎么样', '是不是', '有没有', '能不能', '会不会', '一下子', '有时候', '比如说',
  '比如', '接着', '最后', '首先', '其次', '另外', '此外', '总之', '反正', '即使', '无论', '很有意思', '这是', '那是',
]);

/** 以虚词开头的共享短语多半是句子套话（「我们觉得…」「这是一个…」），整条丢弃而不是硬切 */
const FILLER_PREFIX = /^(?:我们|你们|他们|这是|那是|这个|那个|一个|如果|因为|所以|但是|然后|而且|或者|就是|不是|可以|没有|什么|已经|现在|其实|可能|应该|需要|觉得|感觉|知道|发现|今天|昨天|明天|自己|这样|那样|比较|非常|一直|虽然|不过|当然|真的)/u;

function normalizeText(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(URL, ' ');
}

function addPhrase(counts: Map<string, number>, raw: string): void {
  let phrase = raw.replace(TRAILING_PARTICLES, '');
  if (phrase.length < 2) return;
  if (/^\d+$/.test(phrase)) return;
  if (STOP_PHRASES.has(phrase) || FILLER_PREFIX.test(phrase)) return;
  if (phrase.length > WALK_CLUE_MAX_LEN) phrase = phrase.slice(0, WALK_CLUE_MAX_LEN);
  counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
}

/** 共享的 CJK 短语：把 a 的连续片段按「二元组也出现在 b」缝合成最长短语 */
function sharedCjkPhrases(a: string, b: string): string[] {
  const bBigrams = new Set<string>();
  for (const m of b.matchAll(CJK_RUN)) {
    const run = m[0];
    for (let i = 0; i + 1 < run.length; i += 1) bBigrams.add(run.slice(i, i + 2));
  }
  const counts = new Map<string, number>();
  for (const m of a.matchAll(CJK_RUN)) {
    const run = m[0];
    let start = -1;
    for (let i = 0; i + 1 < run.length; i += 1) {
      const hit = bBigrams.has(run.slice(i, i + 2));
      if (hit && start < 0) start = i;
      if (!hit && start >= 0) {
        addPhrase(counts, run.slice(start, i + 1));
        start = -1;
      }
    }
    if (start >= 0) addPhrase(counts, run.slice(start));
  }
  const ranked = [...counts.entries()]
    .sort((x, y) => y[0].length - x[0].length || y[1] - x[1] || x[0].localeCompare(y[0], 'zh-CN'))
    .map(([phrase]) => phrase);
  // 去掉已被更长保留短语包含的子串
  const kept: string[] = [];
  for (const phrase of ranked) {
    if (kept.some((longer) => longer.includes(phrase))) continue;
    kept.push(phrase);
  }
  return kept;
}

function sharedWords(a: string, b: string): string[] {
  const bWords = new Set<string>();
  for (const m of b.matchAll(WORD)) if (!STOP_WORDS.has(m[0]) && !/^\d+$/.test(m[0])) bWords.add(m[0]);
  const out: string[] = [];
  for (const m of a.matchAll(WORD)) {
    const w = m[0];
    if (STOP_WORDS.has(w) || /^\d+$/.test(w) || !bWords.has(w) || out.includes(w)) continue;
    out.push(w);
  }
  return out.sort((x, y) => y.length - x.length || x.localeCompare(y));
}

export interface SharedClues {
  sharedTags: string[];
  clues: string[];
}

/** 两张笔记之间可解释的共享线索：共享标签 + 最长共享短语 + 共享词 */
export function sharedClues(aText: string, bText: string, limit = WALK_CLUE_LIMIT): SharedClues {
  const aTags = parseTags(aText);
  const bKeys = new Set(parseTags(bText).map((t) => t.key));
  const sharedTags: string[] = [];
  for (const tag of aTags) {
    if (!bKeys.has(tag.key) || sharedTags.includes(tag.name)) continue;
    sharedTags.push(tag.name);
    if (sharedTags.length >= WALK_SHARED_TAG_LIMIT) break;
  }
  // 标签已经单独展示，线索词里不再重复标签名与它的各段
  const tagSegments = new Set<string>();
  for (const name of sharedTags) {
    for (const seg of name.split('/')) if (seg.trim().length >= 2) tagSegments.add(seg.trim());
  }
  const a = normalizeText(aText);
  const b = normalizeText(bText);
  const clues: string[] = [];
  const push = (term: string) => {
    if (tagSegments.has(term)) return;
    if (clues.includes(term) || clues.some((c) => c.includes(term))) return;
    clues.push(term);
  };
  for (const phrase of sharedCjkPhrases(a, b)) {
    if (clues.length >= limit) break;
    push(phrase);
  }
  for (const word of sharedWords(a, b)) {
    if (clues.length >= limit) break;
    push(word);
  }
  return { sharedTags, clues: clues.slice(0, Math.max(0, limit)) };
}

/* ---------- 相关度与候选 ---------- */

/** 相关度百分比：余弦相似度（0–1）直接 ×100，与设置页「相似 N%」同一把尺；非法值按 0 */
export function walkPercent(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.round(Math.min(1, Math.max(0, score)) * 100);
}

/** 从当前笔记出发的相关候选（复用 core 向量与 RELATED_MIN_SCORE；排除自己、回收站、已走过与已用边目标） */
export function rankWalkCandidates(
  current: NoteView,
  pool: readonly NoteView[],
  opts: WalkCandidateOptions = {},
): WalkCandidate[] {
  const byId = new Map(pool.map((note) => [note.id, note]));
  const hits = findRelated(
    { id: current.id, content: current.content, createdAt: current.createdAt },
    pool,
    {
      limit: opts.limit ?? WALK_CANDIDATE_LIMIT,
      minScore: opts.minScore ?? RELATED_MIN_SCORE,
      excludeIds: [...(opts.excludeIds ?? []), ...(opts.excludeEdgeTargets ?? [])],
    },
  );
  const out: WalkCandidate[] = [];
  for (const hit of hits) {
    const note = byId.get(hit.id);
    if (!note) continue;
    const shared = sharedClues(current.content, note.content);
    out.push({
      id: hit.id,
      score: hit.score,
      percent: walkPercent(hit.score),
      sharedTags: shared.sharedTags,
      clues: shared.clues,
    });
  }
  return out;
}

/* ---------- 足迹与步建构 ---------- */

export function startStep(noteId: string): WalkStep {
  return { noteId, via: 'start', fromId: null, score: null, sharedTags: [], clues: [] };
}

export function driftStep(noteId: string): WalkStep {
  return { noteId, via: 'drift', fromId: null, score: null, sharedTags: [], clues: [] };
}

export function traceStep(fromId: string, candidate: WalkCandidate): WalkStep {
  return {
    noteId: candidate.id,
    via: 'trace',
    fromId,
    score: candidate.score,
    sharedTags: [...candidate.sharedTags],
    clues: [...candidate.clues],
  };
}

/** 已走过的有向边键 `from>to`（id 为 UUID，不含 `>`） */
export function edgeKey(fromId: string, toId: string): string {
  return `${fromId}>${toId}`;
}

/** 当前笔记已用边的目标 id 列表（回退后再走时不走回头路） */
export function usedTargetsFrom(edges: readonly string[], fromId: string): string[] {
  const prefix = `${fromId}>`;
  return edges.filter((edge) => edge.startsWith(prefix)).map((edge) => edge.slice(prefix.length));
}

/** 只保留 from 仍在足迹里的已用边（回退截断后清理） */
export function pruneEdges(edges: readonly string[], trail: readonly WalkStep[]): string[] {
  const ids = new Set(trail.map((s) => s.noteId));
  return edges.filter((edge) => {
    const cut = edge.indexOf('>');
    return cut > 0 && ids.has(edge.slice(0, cut));
  });
}

/**
 * 把持久化的足迹裁剪为合法前缀：笔记不在候选池（被删/换了范围）、断链、重复都会截断；
 * 首步一律规整为起点，非循迹步不带线索。
 */
export function pruneTrail(trail: readonly WalkStep[], poolIds: ReadonlySet<string>): WalkStep[] {
  const kept: WalkStep[] = [];
  const seen = new Set<string>();
  for (const step of trail) {
    if (!poolIds.has(step.noteId) || seen.has(step.noteId)) break;
    if (kept.length === 0) {
      kept.push(step.via === 'start' ? step : startStep(step.noteId));
      seen.add(step.noteId);
      continue;
    }
    const prev = kept[kept.length - 1]!;
    if (step.via === 'trace') {
      if (step.fromId !== prev.noteId) break;
      kept.push(step);
    } else {
      kept.push({ noteId: step.noteId, via: 'drift', fromId: null, score: null, sharedTags: [], clues: [] });
    }
    seen.add(step.noteId);
  }
  return kept;
}

/** 随缘翻一张：尽量不翻到当前这张；其余沿用 pickRandom 的最近 20 条去重 */
export function driftPick(
  pool: readonly NoteView[],
  currentId: string | null,
  recent: readonly string[],
  rnd: () => number = Math.random,
): NoteView | null {
  if (pool.length === 0) return null;
  const others = currentId !== null && pool.length > 1 ? pool.filter((n) => n.id !== currentId) : [...pool];
  return pickRandom(others, [...recent], rnd);
}

/**
 * 循迹起点：在候选池里随机试探至多 `probes` 张，优先挑一张「有相关笔记可走」的；
 * 全部都没有相关笔记时回落到随缘翻一张（保证起点不立刻走进死路）。
 */
export function pickTraceStart(
  pool: readonly NoteView[],
  recent: readonly string[],
  rnd: () => number = Math.random,
  probes = 24,
): NoteView | null {
  if (pool.length === 0) return null;
  const remaining = [...pool];
  const limit = Math.min(probes, remaining.length);
  for (let i = 0; i < limit; i += 1) {
    const index = Math.min(remaining.length - 1, Math.floor(rnd() * remaining.length));
    const [note] = remaining.splice(index, 1);
    if (!note) continue;
    if (rankWalkCandidates(note, pool, { limit: 1 }).length > 0) return note;
  }
  return driftPick(pool, null, recent, rnd);
}

/** 笔记年龄（整天，向下取整；异常时钟按 0） */
export function walkAgeDays(createdAt: number, now: number): number {
  return Math.max(0, Math.floor((now - createdAt) / DAY_MS));
}

/** 候选池里最早一张的天数（空池为 0） */
export function poolOldestDays(pool: readonly Pick<NoteView, 'createdAt'>[], now: number): number {
  let oldest: number | null = null;
  for (const note of pool) if (oldest === null || note.createdAt < oldest) oldest = note.createdAt;
  return oldest === null ? 0 : walkAgeDays(oldest, now);
}

/** 一程小结：步数、最远天数、途经标签（每张去重、按次数与名称排序） */
export function summarizeWalk(
  trail: readonly WalkStep[],
  pool: readonly Pick<NoteView, 'id' | 'content' | 'createdAt'>[],
  now: number,
): WalkSummary {
  const byId = new Map(pool.map((note) => [note.id, note]));
  let oldest: number | null = null;
  const tagMap = new Map<string, WalkTagCount>();
  let steps = 0;
  for (const step of trail) {
    const note = byId.get(step.noteId);
    if (!note) continue;
    steps += 1;
    if (oldest === null || note.createdAt < oldest) oldest = note.createdAt;
    for (const tag of parseTags(note.content)) {
      const cur = tagMap.get(tag.key);
      if (cur) cur.count += 1;
      else tagMap.set(tag.key, { key: tag.key, name: tag.name, count: 1 });
    }
  }
  const tags = [...tagMap.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
  return { steps, oldestDays: oldest === null ? 0 : walkAgeDays(oldest, now), tags };
}
/** 候选与小结算用的单行摘录：剥离标签与富文本标记，压成一行并按长度截断（空正文返回空串） */
export function walkSnippet(content: string, max = 44): string {
  const flat = richToPlain(splitCardTags(content).body).replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max)}…`;
}
