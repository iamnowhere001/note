import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LLM_TASK_IDS,
  isLlmTaskId,
  llmTaskSpec,
  type MapInsightInput,
} from './taskRegistry.ts';
import {
  buildAnnotationPrompt,
  type AnnotationInput,
  type AnnotationLine,
} from './annotation.ts';
import {
  buildWeeklyAnnotationPrompt,
  type WeeklyAnnotationInput,
  type WeeklyAnnotationLine,
} from './weeklyAnnotation.ts';
import { buildMapPrompt, type MapAiCache } from '../map/mapInsight.ts';
import { buildCognitiveMap, type MapNoteInput } from '../map/cognitiveMap.ts';

const NOTE_INPUT: AnnotationInput = {
  noteId: 'n1',
  content: '今天的笔记正文写了不少东西',
  ageDays: 3,
  sharedClues: ['上下文'],
  sharedTags: ['产品'],
  prevContent: null,
};

const PAIR_INPUT: AnnotationInput = {
  ...NOTE_INPUT,
  pairNoteId: 'n2',
  pairContent: '另一张相关笔记的正文内容',
  pairRelation: 68,
};

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 22, 4, 0, 0);
const NOTES: MapNoteInput[] = [
  { id: 'a1', content: '#读书 卡片笔记写作法：记下来只是开始。', createdAt: NOW - 20 * DAY, deletedAt: null },
  { id: 'a2', content: '#读书 重读笔记：旧笔记愿意回头看才算数。', createdAt: NOW - 9 * DAY, deletedAt: null },
  { id: 'b1', content: '#产品 本地优先意味着点发送就落库。', createdAt: NOW - 3 * DAY, deletedAt: null },
];
const MAP_INPUT: MapInsightInput = { map: buildCognitiveMap(NOTES, NOW), snippets: new Map() };

function weeklyInput(): WeeklyAnnotationInput {
  return {
    weekKey: '2026-03-16',
    rangeLabel: '3月16日–3月22日',
    weekNoteCount: 8,
    activeDays: 4,
    tags: ['读书', '写作'],
    cards: Array.from({ length: 8 }, (_, i) => ({
      id: `card-${i}`,
      content: `第 ${i + 1} 条：${'细'.repeat(40)}`,
      createdAt: new Date(2026, 2, 16 + i, 9).getTime(),
    })),
    previousAnnotation: null,
  };
}

function memStorage() {
  const data = new Map<string, string>();
  return {
    data,
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LLM 任务注册表：文档选区问 AI（M104-06）', () => {
  it('parse 按动作校验并带模型 / 时间戳；沉默与非法输出透传；persist 写入 note.doc.ai.v1 缓存', () => {
    const spec = llmTaskSpec('doc.selection');
    const base = { docId: 'd1', title: '卡片笔记', selection: '记下来只是开始，愿意回头看才算数；很多想法写下来的时候并不完整。' };
    const ok = spec.parse('{"keywords":["重读","笔记","写作"],"text":"想起几张卡"}', 'doc-model', { ...base, action: 'related' });
    expect(ok).toMatchObject({ status: 'ok', value: { text: '想起几张卡', keywords: ['重读', '笔记', '写作'], model: 'doc-model', at: expect.any(Number) } });
    expect(spec.parse('无', null, { ...base, action: 'explain' })).toEqual({ status: 'silence' });
    expect(spec.parse('这是一段陈述句，不是问句。', null, { ...base, action: 'reflect' })).toEqual({ status: 'error', code: 'invalid_output' });
    if (ok.status !== 'ok') throw new Error('expected ok');
    expect(spec.cachedModel?.(ok.value)).toBe('doc-model');
    expect(spec.valueChars?.(ok.value)).toBe(ok.value.text.length + 6);
  });
});

describe('LLM 任务注册表（M104-02）：把现有四个大模型任务登记为纯描述', () => {
  it('覆盖已登记任务：批注 / 对读 / 周记 / 文档选区属旁注，地图解读属洞见；超时与思考策略沿用迁移前', () => {
    expect([...LLM_TASK_IDS]).toEqual(['annotation.single', 'annotation.pair', 'annotation.weekly', 'map.insight', 'doc.selection', 'doc.digest', 'doc.qa', 'doc.polish', 'related.pick', 'tag.suggest', 'weekly.page']);
    expect(llmTaskSpec('doc.selection')).toMatchObject({ id: 'doc.selection', layer: 'sidenote', timeoutMs: 60_000, fastThinking: true });
    expect(llmTaskSpec('annotation.single')).toMatchObject({ id: 'annotation.single', layer: 'sidenote', timeoutMs: 60_000, fastThinking: true });
    expect(llmTaskSpec('annotation.pair')).toMatchObject({ id: 'annotation.pair', layer: 'sidenote', timeoutMs: 60_000, fastThinking: true });
    expect(llmTaskSpec('annotation.weekly')).toMatchObject({ id: 'annotation.weekly', layer: 'sidenote', timeoutMs: 60_000, fastThinking: true });
    expect(llmTaskSpec('map.insight')).toMatchObject({ id: 'map.insight', layer: 'insight', timeoutMs: 90_000, fastThinking: false });
    expect(llmTaskSpec('doc.digest')).toMatchObject({ id: 'doc.digest', layer: 'insight', timeoutMs: 90_000, fastThinking: false });
    expect(llmTaskSpec('doc.qa')).toMatchObject({ id: 'doc.qa', layer: 'insight', timeoutMs: 90_000, fastThinking: false });
    expect(llmTaskSpec('related.pick')).toMatchObject({ id: 'related.pick', layer: 'insight', timeoutMs: 90_000, fastThinking: false });
    expect(llmTaskSpec('tag.suggest')).toMatchObject({ id: 'tag.suggest', layer: 'insight', timeoutMs: 90_000, fastThinking: false });
    expect(llmTaskSpec('weekly.page')).toMatchObject({ id: 'weekly.page', layer: 'insight', timeoutMs: 90_000, fastThinking: false });
    expect(isLlmTaskId('annotation.single')).toBe(true);
    expect(isLlmTaskId('annotation.unknown')).toBe(false);
  });

  it('单卡与对读批注：提示词与既有内核逐字一致，成功值带模型名与时间戳，沉默与无效输出透传', () => {
    const single = llmTaskSpec('annotation.single');
    const pair = llmTaskSpec('annotation.pair');
    expect(single.buildPrompt(NOTE_INPUT)).toEqual(buildAnnotationPrompt(NOTE_INPUT));
    expect(pair.buildPrompt(PAIR_INPUT)).toEqual(buildAnnotationPrompt(PAIR_INPUT));
    expect(pair.buildPrompt(PAIR_INPUT).system).not.toBe(single.buildPrompt(NOTE_INPUT).system);

    const ok = single.parse('「这句话反过来也成立吗？」\n解释：……', 'ann-model', NOTE_INPUT);
    expect(ok).toMatchObject({ status: 'ok', value: { text: '这句话反过来也成立吗？', model: 'ann-model', at: expect.any(Number) } });
    expect(single.parse('无', null, NOTE_INPUT)).toEqual({ status: 'silence' });
    expect(single.parse('这段写得很有洞察力。', null, NOTE_INPUT)).toEqual({ status: 'error', code: 'invalid_output' });
    expect(pair.parse('两段话哪里互相拉扯？', 'pair-model', PAIR_INPUT)).toMatchObject({
      status: 'ok',
      value: { text: '两段话哪里互相拉扯？', model: 'pair-model' },
    });
  });

  it('周记批注 v2：提示词与既有内核一致，只接受 3 关键词 + 拉扯 + 一问的 JSON，沉默与纯文本分别处理', () => {
    const spec = llmTaskSpec('annotation.weekly');
    const input = weeklyInput();
    expect(spec.buildPrompt(input)).toEqual(buildWeeklyAnnotationPrompt(input));
    expect(spec.parse('{"keywords":["慢","先跑","节奏"],"tension":"你在「慢」与「先跑」之间来回。","question":"哪一个更像你的节奏？"}', 'week-model', input)).toMatchObject({
      status: 'ok',
      value: {
        keywords: ['慢', '先跑', '节奏'],
        tension: '你在「慢」与「先跑」之间来回。',
        question: '哪一个更像你的节奏？',
        text: '你在「慢」与「先跑」之间来回。哪一个更像你的节奏？',
        model: 'week-model',
      },
    });
    expect(spec.parse('无', null, input)).toEqual({ status: 'silence' });
    expect(spec.parse('这周你到底想快还是想慢？', null, input)).toEqual({ status: 'error', code: 'invalid_output' });
  });

  it('地图解读：提示词与既有内核一致，JSON 校验失败判无效输出，写入沿用双校验', () => {
    const spec = llmTaskSpec('map.insight');
    expect(spec.buildPrompt(MAP_INPUT)).toEqual(buildMapPrompt(MAP_INPUT.map, MAP_INPUT.snippets));
    const regionId = MAP_INPUT.map.regions[0]!.id;
    expect(
      spec.parse(JSON.stringify({ names: { [regionId]: '读写之间', 'unknown:id': '丢弃' }, reading: '两片高地。' }), 'map-model', MAP_INPUT),
    ).toEqual({
      status: 'ok',
      value: { reading: '两片高地。', names: { [regionId]: '读写之间' }, model: 'map-model' },
    });
    expect(spec.parse('不是 JSON', null, MAP_INPUT)).toEqual({ status: 'error', code: 'invalid_output' });

    const valid: MapAiCache = { reading: '两片高地。', names: { [regionId]: '读写之间' }, model: 'map-model' };
    expect(spec.persist?.(MAP_INPUT, valid)).toEqual(valid);
    expect(spec.persist?.(MAP_INPUT, { names: {}, reading: '' })).toBeNull();
  });

  it('批注任务缓存读写走既有存储：写入后能按同一输入读回，空库返回 null', () => {
    const single = llmTaskSpec('annotation.single');
    expect(single.readCache?.(NOTE_INPUT)).toBeNull();
    vi.stubGlobal('localStorage', memStorage());
    const line: AnnotationLine = { text: '这句话反过来也成立吗？', model: 'ann-model', at: 123 };
    expect(single.persist?.(NOTE_INPUT, line)).toEqual(line);
    expect(single.readCache?.(NOTE_INPUT)).toEqual(line);

    const weekly = llmTaskSpec('annotation.weekly');
    const input = weeklyInput();
    expect(weekly.readCache?.(input)).toBeNull();
    const weeklyLine: WeeklyAnnotationLine = {
      keywords: ['慢', '先跑', '节奏'],
      tension: '你在「慢」与「先跑」之间来回。',
      question: '哪一个更像你的节奏？',
      text: '你在「慢」与「先跑」之间来回。哪一个更像你的节奏？',
      at: 456,
    };
    expect(weekly.persist?.(input, weeklyLine)).toEqual(weeklyLine);
    expect(weekly.readCache?.(input)).toEqual(weeklyLine);
  });
});
describe('LLM 任务注册表：文档要点与文档问答（M104-07）', () => {
  it('doc.digest：parse 产出要点并带模型 / 时间戳，persist 写 note.doc.ai.v1 缓存并可读回；沉默与非法输出透传', () => {
    const spec = llmTaskSpec('doc.digest');
    const input = { docId: 'd9', title: '卡片方法', content: '# 记下\n写下来只是开始。\n\n# 回看\n回头重读才算数。' };
    const ok = spec.parse('{"points":["先记下来","定期回看","回看时补充"]}', 'm1', input);
    expect(ok).toMatchObject({ status: 'ok', value: { points: ['先记下来', '定期回看', '回看时补充'], model: 'm1', at: expect.any(Number) } });
    expect(spec.parse('无', null, input)).toEqual({ status: 'silence' });
    expect(spec.parse('{"points":["只有一条"]}', null, input)).toEqual({ status: 'error', code: 'invalid_output' });
    if (ok.status !== 'ok') throw new Error('expected ok');
    const map = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    });
    expect(spec.readCache?.(input)).toBeNull();
    const saved = spec.persist?.(input, ok.value);
    expect(saved).toMatchObject({ points: ['先记下来', '定期回看', '回看时补充'] });
    expect(spec.readCache?.(input)?.points).toEqual(['先记下来', '定期回看', '回看时补充']);
    expect([...map.keys()][0]).toMatch(/^note\.doc\.ai\.v1\.d9\.[a-z0-9]+\.digest$/);
    expect(spec.cachedModel?.(ok.value)).toBe('m1');
    expect(spec.valueChars?.(ok.value)).toBe(4 + 4 + 5);
  });

  it('doc.qa：parse 校验引用来自传入分块，依据不足固定句回 silence；不吃缓存', () => {
    const spec = llmTaskSpec('doc.qa');
    const input = { title: '卡片方法', question: '为什么要回看？', chunks: [{ heading: '回看', text: '回头重读才算数。' }] };
    const ok = spec.parse('回看才能把想法变成自己的 [§ 回看]。', 'm2', input);
    expect(ok).toMatchObject({ status: 'ok', value: { answer: '回看才能把想法变成自己的 [§ 回看]。', refs: ['回看'], model: 'm2', at: expect.any(Number) } });
    expect(spec.parse('文档里没有提到。', null, input)).toEqual({ status: 'silence' });
    expect(spec.parse('结论 [§ 伪造标题]', null, input)).toEqual({ status: 'error', code: 'invalid_output' });
    expect(spec.parse('只有结论没有引用。', null, input)).toEqual({ status: 'error', code: 'invalid_output' });
    expect(spec.readCache).toBeUndefined();
    expect(spec.persist).toBeUndefined();
  });

  it('doc.polish：起草层、无缓存，parse 清洗并带动作落值；空输出判 invalid_output', () => {
    const spec = llmTaskSpec('doc.polish');
    expect(spec).toMatchObject({ id: 'doc.polish', layer: 'draft', timeoutMs: 90_000, fastThinking: false });
    const input = { title: '卡片方法', selection: '写下来只是开始', action: 'condense' as const };
    const ok = spec.parse('  精简后：写下来是开始。  ', 'm3', input);
    expect(ok).toMatchObject({ status: 'ok', value: { text: '写下来是开始。', action: 'condense', model: 'm3', at: expect.any(Number) } });
    if (ok.status !== 'ok') return;
    expect(spec.valueChars?.(ok.value)).toBe('写下来是开始。'.length);
    expect(spec.cachedModel).toBeUndefined();
    expect(spec.readCache).toBeUndefined();
    expect(spec.persist).toBeUndefined();
    expect(spec.parse('   ', null, input)).toEqual({ status: 'error', code: 'invalid_output' });
  });

  it('related.pick：洞见层、缓存 note.related.ai.v1.*；parse 只收候选 id，未知 id 判 invalid_output，沉默透传', () => {
    const spec = llmTaskSpec('related.pick');
    const input = {
      noteId: 'n1',
      content: '记下来只是开始，愿意回头看才算数。',
      candidates: [{ id: 'n2', excerpt: '回头看才算数。' }],
    };
    const ok = spec.parse('{"picks":[{"id":"n2","reason":"都强调回头看"}]}', 'm4', input);
    expect(ok).toMatchObject({
      status: 'ok',
      value: { picks: [{ id: 'n2', reason: '都强调回头看' }], model: 'm4', at: expect.any(Number) },
    });
    expect(spec.parse('{"picks":[{"id":"n9","reason":"乱编"}]}', null, input)).toEqual({ status: 'error', code: 'invalid_output' });
    expect(spec.parse('无', null, input)).toEqual({ status: 'silence' });
    if (ok.status !== 'ok') return;
    expect(spec.cachedModel?.(ok.value)).toBe('m4');
    expect(spec.valueChars?.(ok.value)).toBe('都强调回头看'.length);

    const map = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    });
    expect(spec.readCache?.(input)).toBeNull();
    const saved = spec.persist?.(input, ok.value);
    expect(saved?.picks).toEqual([{ id: 'n2', reason: '都强调回头看' }]);
    expect(spec.readCache?.(input)?.picks).toEqual([{ id: 'n2', reason: '都强调回头看' }]);
    expect([...map.keys()][0]).toMatch(/^note\.related\.ai\.v1\.n1\.[a-z0-9]+$/);
  });

  it('tag.suggest：洞见层、无缓存；parse 只收已有标签，新造标签判 invalid_output', () => {
    const spec = llmTaskSpec('tag.suggest');
    const input = { noteId: 'n1', content: '#读书 记下来只是开始。', tags: ['读书', '卡片笔记', '产品'] };
    const ok = spec.parse('{"tags":["卡片笔记"]}', 'm5', input);
    expect(ok).toMatchObject({ status: 'ok', value: { tags: ['卡片笔记'], model: 'm5', at: expect.any(Number) } });
    if (ok.status !== 'ok') return;
    expect(spec.valueChars?.(ok.value)).toBe('卡片笔记'.length);
    expect(spec.cachedModel).toBeUndefined();
    expect(spec.readCache).toBeUndefined();
    expect(spec.persist).toBeUndefined();
    expect(spec.parse('{"tags":["新造标签"]}', null, input)).toEqual({ status: 'error', code: 'invalid_output' });
    expect(spec.parse('无', null, input)).toEqual({ status: 'silence' });
  });

  it('weekly.page：洞见层、缓存 note.weekly.page.v1.* 周快照；parse 要求关键词 + 三条要点 + 一个问句，沉默与无效输出透传', () => {
    const spec = llmTaskSpec('weekly.page');
    const input = weeklyInput();
    const payload = {
      keywords: ['慢', '先跑'],
      points: ['第一条要点。', '第二条要点。', '第三条要点。'],
      question: '这周哪一种节奏更像你？',
    };
    const ok = spec.parse(JSON.stringify(payload), 'm6', input);
    expect(ok).toMatchObject({
      status: 'ok',
      value: { keywords: payload.keywords, points: payload.points, question: payload.question, model: 'm6', at: expect.any(Number) },
    });
    if (ok.status !== 'ok') throw new Error('应当通过');
    expect(spec.cachedModel?.(ok.value)).toBe('m6');
    expect(spec.valueChars?.(ok.value)).toBe(payload.keywords.join('').length + payload.points.join('').length + payload.question.length);
    expect(spec.parse('无', null, input)).toEqual({ status: 'silence' });
    expect(spec.parse(JSON.stringify({ ...payload, points: payload.points.slice(0, 2) }), null, input)).toEqual({
      status: 'error',
      code: 'invalid_output',
    });

    const map = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    });
    expect(spec.readCache?.(input)).toBeNull();
    expect(spec.persist?.(input, ok.value)).toMatchObject({ keywords: payload.keywords });
    expect(spec.readCache?.(input)?.question).toBe(payload.question);
    expect([...map.keys()][0]).toMatch(/^note\.weekly\.page\.v1\./);
  });
});
