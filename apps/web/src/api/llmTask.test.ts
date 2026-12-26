import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LlmConfig } from '../domain/ai/llmConfig.ts';
import {
  annotationKeyFor,
  readAnnotationForInput,
  writeAnnotationForInput,
  type AnnotationInput,
} from '../domain/ai/annotation.ts';
import type { WeeklyAnnotationInput } from '../domain/ai/weeklyAnnotation.ts';
import { buildCognitiveMap, type MapNoteInput } from '../domain/map/cognitiveMap.ts';
import type { LlmTaskId } from '../domain/ai/taskRegistry.ts';
import { readUsageLedger } from '../domain/ai/usageLedger.ts';
import { requestAnnotation, runLlmTask, type FetchLike } from './llm.ts';

const CONFIG: LlmConfig = {
  provider: 'deepseek',
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-flash',
  apiKey: 'test-key',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function mockFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init);
  };
  return { calls, fetchImpl };
}

function annotationInput(extra: Partial<AnnotationInput> = {}): AnnotationInput {
  return {
    noteId: 'n1',
    content: '今天的笔记正文',
    ageDays: 3,
    sharedClues: ['上下文'],
    sharedTags: ['产品'],
    prevContent: null,
    ...extra,
  };
}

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

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 22, 4, 0, 0);
const NOTES: MapNoteInput[] = [
  { id: 'a1', content: '#读书 卡片笔记写作法：记下来只是开始。', createdAt: NOW - 20 * DAY, deletedAt: null },
  { id: 'a2', content: '#读书 重读笔记：旧笔记愿意回头看才算数。', createdAt: NOW - 9 * DAY, deletedAt: null },
  { id: 'b1', content: '#产品 本地优先意味着点发送就落库。', createdAt: NOW - 3 * DAY, deletedAt: null },
];

function storedKeys(): string[] {
  const s = globalThis.localStorage;
  return Array.from({ length: s.length }, (_, i) => s.key(i) ?? '');
}

function memLocalStorage() {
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

describe('统一大模型任务运行 runLlmTask（M104-02）：注册表调度、缓存优先与运行元信息', () => {
  it('返回结果与运行元信息：模型、耗时、usage、字数与缓存未命中；请求体仍按任务策略关思考且不带采样参数', async () => {
    vi.stubGlobal('localStorage', memLocalStorage());
    const reply = '这句反过来也成立吗？';
    const { calls, fetchImpl } = mockFetch(() =>
      jsonResponse({
        model: 'ann-model',
        usage: { prompt_tokens: 120, completion_tokens: 12, total_tokens: 132 },
        choices: [{ message: { content: reply } }],
      }),
    );
    const res = await runLlmTask('annotation.single', annotationInput(), { config: CONFIG, fetchImpl });
    expect(res.ok).toBe(true);
    if (!res.ok || 'silence' in res) throw new Error('应当返回批注值');
    expect(res.value).toMatchObject({ text: reply, model: 'ann-model' });
    expect(res.meta).toMatchObject({
      taskId: 'annotation.single',
      model: 'ann-model',
      cached: false,
      usage: { promptTokens: 120, completionTokens: 12, totalTokens: 132 },
      replyChars: reply.length,
    });
    expect(res.meta.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(res.meta.elapsedMs).toBeLessThan(5000);
    expect(res.meta).not.toHaveProperty('errorCode');
    const body = JSON.parse(String(calls[0]!.init.body)) as {
      messages: Array<{ content: string }>;
      thinking?: unknown;
      temperature?: number;
      max_tokens?: number;
    };
    expect(res.meta.promptChars).toBe(body.messages.reduce((sum, m) => sum + m.content.length, 0));
    expect(body.thinking).toEqual({ type: 'disabled' });
    expect(body.temperature).toBeUndefined();
    expect(body.max_tokens).toBeUndefined();
  });

  it('注册表四个任务都能经由 runLlmTask 完成请求并按各自契约返回结果与任务 id', async () => {
    vi.stubGlobal('localStorage', memLocalStorage());
    const single = await runLlmTask('annotation.single', annotationInput(), {
      config: CONFIG,
      fetchImpl: mockFetch(() => jsonResponse({ model: 'm1', choices: [{ message: { content: '这句反过来也成立吗？' } }] })).fetchImpl,
    });
    expect(single).toMatchObject({ ok: true, value: { text: '这句反过来也成立吗？' }, meta: { taskId: 'annotation.single' } });

    const pair = await runLlmTask(
      'annotation.pair',
      annotationInput({ pairNoteId: 'n2', pairContent: '另一张相关笔记正文', pairRelation: 60 }),
      {
        config: CONFIG,
        fetchImpl: mockFetch(() => jsonResponse({ model: 'm2', choices: [{ message: { content: '两段话哪里互相拉扯？' } }] })).fetchImpl,
      },
    );
    expect(pair).toMatchObject({ ok: true, value: { text: '两段话哪里互相拉扯？' }, meta: { taskId: 'annotation.pair' } });

    const weekly = await runLlmTask('annotation.weekly', weeklyInput(), {
      config: CONFIG,
      fetchImpl: mockFetch(() =>
        jsonResponse({ model: 'm3', choices: [{ message: { content: '{"keywords":["慢","先跑","节奏"],"tension":"你在「慢」与「先跑」之间来回。","question":"哪一个更像你的节奏？"}' } }] }),
      ).fetchImpl,
    });
    expect(weekly).toMatchObject({
      ok: true,
      value: {
        keywords: ['慢', '先跑', '节奏'],
        tension: '你在「慢」与「先跑」之间来回。',
        question: '哪一个更像你的节奏？',
        text: '你在「慢」与「先跑」之间来回。哪一个更像你的节奏？',
      },
      meta: { taskId: 'annotation.weekly' },
    });

    const map = buildCognitiveMap(NOTES, NOW);
    const regionId = map.regions[0]!.id;
    const mapRes = await runLlmTask(
      'map.insight',
      { map, snippets: new Map<string, string>() },
      {
        config: CONFIG,
        fetchImpl: mockFetch(() =>
          jsonResponse({
            model: 'm4',
            choices: [{ message: { content: JSON.stringify({ names: { [regionId]: '读写之间' }, reading: '两片高地。' }) } }],
          }),
        ).fetchImpl,
      },
    );
    expect(mapRes).toMatchObject({
      ok: true,
      value: { reading: '两片高地。', names: { [regionId]: '读写之间' }, model: 'm4' },
      meta: { taskId: 'map.insight' },
    });
  });

  it('默认缓存优先：命中本机缓存时不发请求且 meta.cached 为真、耗时 0；refresh 重新请求并覆盖缓存', async () => {
    vi.stubGlobal('localStorage', memLocalStorage());
    const input = annotationInput();
    const first = mockFetch(() =>
      jsonResponse({ model: 'ann-model', choices: [{ message: { content: '这句反过来也成立吗？' } }] }),
    );
    const initial = await runLlmTask('annotation.single', input, { config: CONFIG, fetchImpl: first.fetchImpl });
    expect(initial).toMatchObject({ ok: true, meta: { cached: false } });
    expect(first.calls).toHaveLength(1);
    expect(globalThis.localStorage.getItem(annotationKeyFor(input))).not.toBeNull();

    const shouldNotCall = mockFetch(() => jsonResponse({}));
    const hit = await runLlmTask('annotation.single', input, { config: CONFIG, fetchImpl: shouldNotCall.fetchImpl });
    expect(hit).toMatchObject({
      ok: true,
      value: { text: '这句反过来也成立吗？', model: 'ann-model' },
      meta: { cached: true, elapsedMs: 0, model: 'ann-model', taskId: 'annotation.single' },
    });
    if (!hit.ok || 'silence' in hit) throw new Error('应当命中缓存');
    expect(hit.meta.promptChars).toBeGreaterThan(0);
    expect(hit.meta.replyChars).toBe('这句反过来也成立吗？'.length);
    expect(shouldNotCall.calls).toHaveLength(0);

    const second = mockFetch(() =>
      jsonResponse({ model: 'ann-model', choices: [{ message: { content: '换个说法这句还成立吗？' } }] }),
    );
    const refreshed = await runLlmTask('annotation.single', input, { config: CONFIG, fetchImpl: second.fetchImpl, refresh: true });
    expect(refreshed).toMatchObject({ ok: true, value: { text: '换个说法这句还成立吗？' }, meta: { cached: false } });
    expect(second.calls).toHaveLength(1);
    expect(readAnnotationForInput(input)?.text).toBe('换个说法这句还成立吗？');
  });

  it('debug 调试模式既不读也不写正式缓存：照常发请求并回传元信息', async () => {
    vi.stubGlobal('localStorage', memLocalStorage());
    const input = annotationInput();
    const cachedLine = { text: '缓存里原本的这句成立吗？', model: 'cached-model', at: 123 };
    writeAnnotationForInput(input, cachedLine);
    const { calls, fetchImpl } = mockFetch(() =>
      jsonResponse({ model: 'debug-model', choices: [{ message: { content: '调试时问的新问题？' } }] }),
    );
    const res = await runLlmTask('annotation.single', input, { config: CONFIG, fetchImpl, debug: true });
    expect(res).toMatchObject({
      ok: true,
      value: { text: '调试时问的新问题？', model: 'debug-model' },
      meta: { cached: false, model: 'debug-model' },
    });
    expect(calls).toHaveLength(1);
    expect(readAnnotationForInput(input)).toEqual(cachedLine);
    // 调试不写正式缓存，只多出一条本机用量账本
    expect(storedKeys().filter((key) => key.startsWith('note.annot.'))).toHaveLength(1);
    expect(storedKeys()).toContain('note.llm.usage.v1');
  });

  it('失败、沉默与无效输出都带运行元信息：错误码写进 meta.errorCode，且都不写缓存', async () => {
    vi.stubGlobal('localStorage', memLocalStorage());
    const auth = mockFetch(() => jsonResponse({ error: { message: 'bad key' } }, 401));
    const failed = await runLlmTask('annotation.single', annotationInput(), { config: CONFIG, fetchImpl: auth.fetchImpl });
    expect(failed).toMatchObject({
      ok: false,
      code: 'auth',
      meta: { taskId: 'annotation.single', model: null, cached: false, errorCode: 'auth', replyChars: 0 },
    });
    expect(failed.meta.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(failed.meta.promptChars).toBeGreaterThan(0);

    const silence = mockFetch(() => jsonResponse({ choices: [{ message: { content: '无' } }] }));
    const silent = await runLlmTask('annotation.weekly', weeklyInput(), { config: CONFIG, fetchImpl: silence.fetchImpl });
    expect(silent).toMatchObject({
      ok: true,
      silence: true,
      meta: { taskId: 'annotation.weekly', cached: false, replyChars: 1 },
    });

    const comment = '这段写得很有洞察力。';
    const invalid = mockFetch(() => jsonResponse({ choices: [{ message: { content: comment } }] }));
    const bad = await runLlmTask('annotation.single', annotationInput({ noteId: 'n9' }), {
      config: CONFIG,
      fetchImpl: invalid.fetchImpl,
    });
    expect(bad).toMatchObject({
      ok: false,
      code: 'invalid_output',
      meta: { errorCode: 'invalid_output', replyChars: comment.length },
    });
    expect(storedKeys()).toEqual(['note.llm.usage.v1']);
  });

  it('未知任务 id 不发请求：直接返回带元信息的无效输出', async () => {
    const { calls, fetchImpl } = mockFetch(() => jsonResponse({}));
    const res = await runLlmTask('annotation.unknown' as unknown as LlmTaskId, annotationInput(), { config: CONFIG, fetchImpl });
    expect(res).toMatchObject({
      ok: false,
      code: 'invalid_output',
      meta: { taskId: 'annotation.unknown', cached: false, elapsedMs: 0, promptChars: 0, replyChars: 0, errorCode: 'invalid_output' },
    });
    expect(calls).toHaveLength(0);
  });

  it('旧入口 requestAnnotation 保持「调用即请求」：已有缓存时也重新请求并更新缓存', async () => {
    vi.stubGlobal('localStorage', memLocalStorage());
    const input = annotationInput();
    writeAnnotationForInput(input, { text: '缓存里的旧问题成立吗？', at: 1 });
    const { calls, fetchImpl } = mockFetch(() =>
      jsonResponse({ model: 'new-model', choices: [{ message: { content: '新请求得到的这个问题成立吗？' } }] }),
    );
    const res = await requestAnnotation(CONFIG, input, { fetchImpl });
    expect(res).toMatchObject({
      status: 'ok',
      annotation: { text: '新请求得到的这个问题成立吗？', model: 'new-model' },
    });
    expect(calls).toHaveLength(1);
    expect(readAnnotationForInput(input)?.text).toBe('新请求得到的这个问题成立吗？');
  });

  it('每次非缓存运行（含调试、沉默、失败）计入本机用量；缓存命中不重复计', async () => {
    vi.stubGlobal('localStorage', memLocalStorage());
    const input = annotationInput();
    const okFetch = mockFetch(() =>
      jsonResponse({
        model: 'ann-model',
        usage: { prompt_tokens: 40, completion_tokens: 10, total_tokens: 50 },
        choices: [{ message: { content: '这句反过来也成立吗？' } }],
      }),
    );
    await runLlmTask('annotation.single', input, { config: CONFIG, fetchImpl: okFetch.fetchImpl });
    expect(readUsageLedger()).toMatchObject({
      total: { runs: 1, tokens: 50, missing: 0 },
      tasks: { 'annotation.single': { runs: 1, tokens: 50, missing: 0 } },
    });

    // 缓存命中不再发请求，也不重复记账
    await runLlmTask('annotation.single', input, { config: CONFIG, fetchImpl: okFetch.fetchImpl });
    expect(readUsageLedger().total.runs).toBe(1);
    expect(okFetch.calls).toHaveLength(1);

    // 调试运行不写缓存，但计入调试桶
    const debugFetch = mockFetch(() =>
      jsonResponse({ model: 'ann-model', usage: { total_tokens: 7 }, choices: [{ message: { content: '再问一句成立吗？' } }] }),
    );
    await runLlmTask('annotation.single', input, { config: CONFIG, debug: true, fetchImpl: debugFetch.fetchImpl });
    expect(readUsageLedger().tasks.debug).toEqual({ runs: 1, tokens: 7, missing: 0 });

    // 沉默也记一次；无 usage 计 missing
    const silenceFetch = mockFetch(() =>
      jsonResponse({ model: 'ann-model', choices: [{ message: { content: '沉默' } }] }),
    );
    await runLlmTask('annotation.single', input, { config: CONFIG, debug: true, fetchImpl: silenceFetch.fetchImpl });
    expect(readUsageLedger().tasks.debug).toEqual({ runs: 2, tokens: 7, missing: 1 });

    // 真实发出但失败的请求也记次数，不累加 tokens
    const failFetch = mockFetch(() => jsonResponse({ error: { message: 'boom' } }, 500));
    const failed = await runLlmTask('annotation.single', input, { config: CONFIG, debug: true, fetchImpl: failFetch.fetchImpl });
    expect(failed.ok).toBe(false);
    expect(readUsageLedger().tasks.debug).toEqual({ runs: 3, tokens: 7, missing: 2 });
  });
});
