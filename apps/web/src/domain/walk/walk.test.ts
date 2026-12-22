import { beforeEach, describe, expect, it } from 'vitest';
import type { NoteView } from '../notes/view.ts';
import { clearRelatedCache } from '../notes/related.ts';
import {
  driftPick,
  driftStep,
  edgeKey,
  pickTraceStart,
  poolOldestDays,
  pruneEdges,
  pruneTrail,
  rankWalkCandidates,
  sharedClues,
  startStep,
  summarizeWalk,
  traceStep,
  usedTargetsFrom,
  walkAgeDays,
  walkSnippet,
  walkPercent,
  type WalkStep,
} from './walk.ts';

const DAY = 24 * 60 * 60 * 1000;

function note(id: string, content: string, createdAt = 1_000, extra: Partial<NoteView> = {}): NoteView {
  return {
    id,
    content,
    createdAt,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    ...extra,
  };
}

describe('随机漫步：可解释的共享线索（M41-01）', () => {
  it('抽出共享标签与最长共享短语，过滤虚词与纯数字，最多 3 条', () => {
    const shared = sharedClues(
      '周末去江边骑行，测试公路车的变速器 #运动/骑行',
      '公路车的变速器需要定期调校，尤其是后拨 #运动/骑行',
    );
    expect(shared.sharedTags).toEqual(['运动/骑行']);
    expect(shared.clues).toEqual(['公路车的变速器']);
    expect(shared.clues.length).toBeLessThanOrEqual(3);
  });

  it('去掉短语两端的语气助词，虚词开头或虚词短语不作为线索', () => {
    const trimmed = sharedClues('关于随机漫步的想法', '随机漫步的乐趣');
    expect(trimmed.clues).toEqual(['随机漫步']);
    const filler = sharedClues('重读卡片笔记，2026 年再看', '整理卡片笔记，2026 年重写');
    expect(filler.clues).toEqual(['卡片笔记']);
    const opening = sharedClues('我们觉得这个想法不错', '我们觉得这个想法一般');
    expect(opening.clues).toEqual([]);
  });

  it('共享英文词按整词交集补充；没有共同内容时返回空线索', () => {
    const words = sharedClues('用 React 写一个 notebook 的搜索框', 'notebook 里的 React 组件');
    expect(words.clues).toContain('notebook');
    expect(words.clues).toContain('react');
    expect(sharedClues('今天做了番茄炒蛋', '周末去东湖骑车')).toEqual({ sharedTags: [], clues: [] });
  });
});

describe('随机漫步：相关度与循迹候选', () => {
  beforeEach(() => {
    clearRelatedCache();
  });

  it('相关度百分比是余弦相似度 ×100 的整数，非法值按 0、越界夹到 0–100', () => {
    expect(walkPercent(0.318)).toBe(32);
    expect(walkPercent(1.2)).toBe(100);
    expect(walkPercent(-0.2)).toBe(0);
    expect(walkPercent(Number.NaN)).toBe(0);
    expect(walkPercent(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('从当前卡片找出相关候选：排除自己、回收站与显式排除，带相关度与线索', () => {
    const pool = [
      note('a', '周末去江边骑行，测试公路车的变速器', 1_000),
      note('b', '公路车变速器调校笔记：后拨需要定期微调 #骑行', 2_000),
      note('x', '公路车变速器已删的副本', 3_000, { deletedAt: 10 }),
      note('d', '公路车变速器已走过', 4_000),
      note('e', '今天做了番茄炒蛋和紫菜汤', 5_000),
    ];
    const hits = rankWalkCandidates(pool[0]!, pool);
    expect(hits.map((c) => c.id).sort()).toEqual(['b', 'd']);
    const hitB = hits.find((c) => c.id === 'b')!;
    expect(hitB.percent).toBe(walkPercent(hitB.score));
    expect(hitB.clues).toContain('变速器');
    expect(hitB.clues).toContain('公路车');
    expect(hitB.clues.length).toBeLessThanOrEqual(3);

    expect(rankWalkCandidates(pool[0]!, pool, { excludeIds: ['b'] }).map((c) => c.id)).toEqual(['d']);
    expect(rankWalkCandidates(pool[0]!, pool, { excludeIds: ['b'], excludeEdgeTargets: ['d'] })).toEqual([]);
    expect(rankWalkCandidates(pool[0]!, pool, { limit: 0 })).toEqual([]);
    expect(rankWalkCandidates(pool[0]!, pool, { minScore: 0.9999 })).toEqual([]);
  });

  it('候选按相关度降序、至多 3 条', () => {
    const pool = [
      note('t', '随机漫步应该沿着线索走，显示相关度', 1_000),
      note('c1', '随机漫步沿着线索走：相关度怎么算', 2_000),
      note('c2', '随机漫步的线索与相关度设计', 3_000),
      note('c3', '随机漫步相关度显示', 4_000),
      note('c4', '随机漫步相关度', 5_000),
    ];
    const hits = rankWalkCandidates(pool[0]!, pool);
    expect(hits).toHaveLength(3);
    for (let i = 1; i < hits.length; i += 1) expect(hits[i - 1]!.score).toBeGreaterThanOrEqual(hits[i]!.score);
  });
});

describe('随机漫步：足迹、边与随缘', () => {
  const cand = (id: string, score = 0.4) => ({ id, score, percent: walkPercent(score), sharedTags: [], clues: [] });

  it('步建构与有向边键：循迹带来源/分数/线索，起点与随缘为空', () => {
    const start = startStep('a');
    expect(start).toMatchObject({ noteId: 'a', via: 'start', fromId: null, score: null });
    const drift = driftStep('b');
    expect(drift).toMatchObject({ via: 'drift', fromId: null, score: null });
    const trace = traceStep('a', { id: 'b', score: 0.41, percent: 41, sharedTags: ['读书'], clues: ['认知'] });
    expect(trace).toMatchObject({ noteId: 'b', via: 'trace', fromId: 'a', score: 0.41, sharedTags: ['读书'], clues: ['认知'] });
    expect(edgeKey('a', 'b')).toBe('a>b');
    expect(usedTargetsFrom(['a>b', 'a>c', 'b>a'], 'a')).toEqual(['b', 'c']);
    expect(pruneEdges(['a>b', 'b>c'], [startStep('b')])).toEqual(['b>c']);
  });

  it('足迹裁剪：缺卡、断链、重复都截断为合法前缀，首步与随缘步规整', () => {
    const trail: WalkStep[] = [startStep('a'), traceStep('a', cand('b')), driftStep('c'), traceStep('b', cand('d'))];
    expect(pruneTrail(trail, new Set(['a', 'b', 'c', 'd'])).map((s) => s.noteId)).toEqual(['a', 'b', 'c']);
    expect(pruneTrail(trail, new Set(['a', 'c', 'd'])).map((s) => s.noteId)).toEqual(['a']);
    expect(pruneTrail([driftStep('a'), traceStep('a', cand('a'))], new Set(['a']))).toEqual([startStep('a')]);
    const broken = [startStep('a'), { ...traceStep('a', cand('b')), fromId: 'zzz' }];
    expect(pruneTrail(broken, new Set(['a', 'b'])).map((s) => s.noteId)).toEqual(['a']);
    const normalized = pruneTrail([startStep('a'), { noteId: 'b', via: 'trace', fromId: null, score: null, sharedTags: [], clues: [] }], new Set(['a', 'b']));
    expect(normalized.map((s) => s.noteId)).toEqual(['a']);
  });

  it('随缘翻一张：优先避开当前这张，并避开最近 20 条', () => {
    const pool = [note('a', '甲'), note('b', '乙'), note('c', '丙')];
    expect(driftPick([], null, [])).toBeNull();
    expect(driftPick([pool[0]!], 'a', [], () => 0)?.id).toBe('a');
    expect(driftPick(pool, 'a', [], () => 0)?.id).toBe('b');
    // 最近 20 条把其余候选全占了时，回退到整个候选池（与新卡片的 pickRandom 一致）
    expect(driftPick(pool, 'a', ['b', 'c'], () => 0)?.id).toBe('b');
    expect(driftPick(pool, 'a', ['b'], () => 0)?.id).toBe('c');
  });

  it('卡片年龄与候选池最早天数按整天向下取整，未来时间按 0', () => {
    expect(walkAgeDays(0, 10 * DAY + 500)).toBe(10);
    expect(walkAgeDays(5 * DAY, 1 * DAY)).toBe(0);
    expect(poolOldestDays([], 100)).toBe(0);
    expect(poolOldestDays([{ createdAt: 5 * DAY + 1 }, { createdAt: 2 * DAY }], 10 * DAY)).toBe(8);
  });
});

describe('随机漫步：一程小结', () => {
  it('汇总步数、最远天数与途经标签（每张去重、按次数与名称排序）', () => {
    const notes = [
      note('a', '开始一张 #读书 #学习', 10 * DAY),
      note('b', '第二张 #读书', 8 * DAY),
      note('c', '第三张 #产品 #读书', 6 * DAY),
    ];
    const trail = [startStep('a'), traceStep('a', { id: 'b', score: 0.5, percent: 50, sharedTags: [], clues: [] }), driftStep('c'), driftStep('gone')];
    const summary = summarizeWalk(trail, notes, 20 * DAY);
    expect(summary.steps).toBe(3);
    expect(summary.oldestDays).toBe(14);
    expect(summary.tags.map((t) => [t.name, t.count])).toEqual([
      ['读书', 3],
      ['产品', 1],
      ['学习', 1],
    ]);
    expect(summarizeWalk([], notes, 20 * DAY)).toEqual({ steps: 0, oldestDays: 0, tags: [] });
  });
});
describe('随机漫步：循迹起点与摘录', () => {
  beforeEach(() => {
    clearRelatedCache();
  });

  it('循迹起点优先挑有相关卡片的；全都没有时回落随缘；空池返回 null', () => {
    const pool = [
      note('solo1', '今天做了番茄炒蛋'),
      note('solo2', '周末去东湖骑车'),
      note('rel1', '卡片笔记写作法：记下来只是开始，愿意回头看才算数', 2_000),
      note('rel2', '卡片笔记写作法读完：回头看旧卡片才算数', 3_000),
    ];
    expect(pickTraceStart(pool, [], () => 0)?.id).toBe('rel1');
    const solo = [note('a', '甲'), note('b', '乙'), note('c', '丙')];
    expect(pickTraceStart(solo, [], () => 0)?.id).toBe('a');
    expect(pickTraceStart([], [], () => 0)).toBeNull();
  });

  it('摘录剥离标签与富文本、压成一行，超长截断，空正文返回空串', () => {
    const flat = walkSnippet('**加粗**的正文\n第二行 #产品');
    expect(flat).toContain('加粗的正文 第二行');
    expect(flat).not.toContain('**');
    expect(flat).not.toContain('\n');
    expect(walkSnippet('#只有标签')).toBe('');
    expect(walkSnippet('一二三四五六七八九十', 4)).toBe('一二三四…');
  });
});
