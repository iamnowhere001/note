import { describe, expect, it } from 'vitest';
import type { LlmConfig } from '../domain/ai/llmConfig.ts';
import type { AnnotationInput } from '../domain/ai/annotation.ts';
import type { WeeklyAnnotationInput } from '../domain/ai/weeklyAnnotation.ts';
import { buildCognitiveMap, type MapNoteInput } from '../domain/map/cognitiveMap.ts';
import {
  chatCompletion,
  requestAnnotation,
  requestMapInsight,
  requestWeeklyAnnotation,
  testLlmConnection,
  type ChatOptions,
  type FetchLike,
} from './llm.ts';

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

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 22, 4, 0, 0);
const NOTES: MapNoteInput[] = [
  { id: 'a1', content: '#读书 卡片笔记写作法：记下来只是开始。', createdAt: NOW - 20 * DAY, deletedAt: null },
  { id: 'a2', content: '#读书 重读笔记：旧笔记愿意回头看才算数。', createdAt: NOW - 9 * DAY, deletedAt: null },
  { id: 'b1', content: '#产品 本地优先意味着点发送就落库。', createdAt: NOW - 3 * DAY, deletedAt: null },
];

describe('大模型 API 客户端：直连用户端点、脱敏错误与按需调用（ADR-0032）', () => {
  it('配置不完整时不发请求，直接返回配置错误码', async () => {
    const { calls, fetchImpl } = mockFetch(() => jsonResponse({}));
    const res = await chatCompletion({ ...CONFIG, apiKey: '' }, [{ role: 'user', content: 'hi' }], { fetchImpl });
    expect(res).toEqual({ ok: false, code: 'config' });
    expect(calls).toHaveLength(0);
  });

  it('请求发往 /chat/completions，带 Bearer 密钥、不带 Cookie 与来源页，并解析模型回复', async () => {
    const { calls, fetchImpl } = mockFetch(() =>
      jsonResponse({ model: 'deepseek-chat', choices: [{ message: { content: ' 连接正常 ' } }] }),
    );
    const res = await chatCompletion(CONFIG, [{ role: 'user', content: 'hi' }], { fetchImpl, temperature: 0.2 });
    expect(res).toMatchObject({ ok: true, text: '连接正常', model: 'deepseek-chat' });
    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.url).toBe('https://api.deepseek.com/chat/completions');
    expect(call.init.method).toBe('POST');
    expect(call.init.credentials).toBe('omit');
    expect(call.init.referrerPolicy).toBe('no-referrer');
    const headers = call.init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer test-key');
    expect(headers['content-type']).toBe('application/json');
    const body = JSON.parse(String(call.init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ model: 'deepseek-flash', stream: false, temperature: 0.2 });
  });

  it('本机回环地址可留空密钥：请求头不带 Authorization', async () => {
    const { calls, fetchImpl } = mockFetch(() => jsonResponse({ choices: [{ message: { content: 'ok' } }] }));
    const local: LlmConfig = { provider: 'custom', baseUrl: 'http://localhost:11434/v1', model: 'local-model', apiKey: '' };
    const res = await chatCompletion(local, [{ role: 'user', content: 'hi' }], { fetchImpl });
    expect(res.ok).toBe(true);
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.authorization).toBeUndefined();
  });

  it('HTTP 错误、网络异常与超时收敛成分类码，且结果里不含密钥或原始报错正文', async () => {
    const auth = mockFetch(() => jsonResponse({ error: { message: 'invalid key test-key' } }, 401));
    const authRes = await chatCompletion(CONFIG, [{ role: 'user', content: 'hi' }], { fetchImpl: auth.fetchImpl });
    expect(authRes).toEqual({ ok: false, code: 'auth', status: 401 });
    expect(JSON.stringify(authRes)).not.toContain('test-key');

    const network = mockFetch(() => {
      throw new TypeError('Failed to fetch');
    });
    expect(await chatCompletion(CONFIG, [], { fetchImpl: network.fetchImpl })).toEqual({ ok: false, code: 'network' });

    const hanging: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const timeoutRes = await chatCompletion(CONFIG, [{ role: 'user', content: 'hi' }], {
      fetchImpl: hanging,
      timeoutMs: 5,
    });
    expect(timeoutRes).toEqual({ ok: false, code: 'timeout' });
  });

  it('连接测试只发送固定探针，不带任何笔记内容，也不带 temperature / max_tokens（兼容推理模型与只接受默认参数的端点）', async () => {
    const { calls, fetchImpl } = mockFetch(() => jsonResponse({ model: 'probe-model', choices: [{ message: { content: '连接正常' } }] }));
    const res = await testLlmConnection(CONFIG, { fetchImpl });
    expect(res).toMatchObject({ ok: true, model: 'probe-model' });
    const body = JSON.parse(String(calls[0]!.init.body)) as { messages: Array<{ content: string }>; max_tokens?: number; temperature?: number };
    expect(body.messages.map((m) => m.content).join('\n')).not.toContain('笔记');
    expect(body.messages[1]!.content).toContain('连接正常');
    expect(body.max_tokens).toBeUndefined();
    expect(body.temperature).toBeUndefined();
    // DeepSeek 的 Flash 默认开启思考：探针显式关闭，避免等待与额外计费
    expect((body as { thinking?: unknown }).thinking).toEqual({ type: 'disabled' });
  });

  it('非 DeepSeek 的自定义端点不发送 thinking 参数（避免被严格校验的端点拒绝）', async () => {
    const { calls, fetchImpl } = mockFetch(() => jsonResponse({ choices: [{ message: { content: '连接正常' } }] }));
    const custom: LlmConfig = { provider: 'custom', baseUrl: 'http://localhost:11434/v1', model: 'local-model', apiKey: '' };
    await testLlmConnection(custom, { fetchImpl });
    const body = JSON.parse(String(calls[0]!.init.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty('thinking');
  });

  it('推理模型：正文为空且 finish_reason=length 判为截断；内联 <think> 时只取最终回答；网关返回 HTML 判为坏响应', async () => {
    const truncated = mockFetch(() => jsonResponse({ choices: [{ message: { content: '', reasoning_content: '很长很长' }, finish_reason: 'length' }] }));
    expect(await chatCompletion(CONFIG, [{ role: 'user', content: 'hi' }], { fetchImpl: truncated.fetchImpl })).toEqual({
      ok: false,
      code: 'truncated',
    });

    const reasoning = mockFetch(() =>
      jsonResponse({ choices: [{ message: { content: '<think>我先想想</think>\n\n这句可以反过来写。' }, finish_reason: 'stop' }] }),
    );
    expect(await chatCompletion(CONFIG, [{ role: 'user', content: 'hi' }], { fetchImpl: reasoning.fetchImpl })).toMatchObject({
      ok: true,
      text: '这句可以反过来写。',
    });

    const html: FetchLike = async () => new Response('<html>Bad Gateway</html>', { status: 200 });
    expect(await chatCompletion(CONFIG, [{ role: 'user', content: 'hi' }], { fetchImpl: html })).toEqual({
      ok: false,
      code: 'bad_response',
    });

    const sse: FetchLike = async () =>
      new Response('data: {"choices":[{"delta":{"content":"连接"},"finish_reason":null}]}\n\ndata: {"choices":[{"delta":{"content":"正常"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    expect(await chatCompletion(CONFIG, [{ role: 'user', content: 'hi' }], { fetchImpl: sse })).toMatchObject({
      ok: true,
      text: '连接正常',
    });
  });

  it('大模型批注：用 buildAnnotationPrompt 的最少片段发请求，按输出契约归一提问并返回结果', async () => {
    const { calls, fetchImpl } = mockFetch(() =>
      jsonResponse({ model: 'ann-model', choices: [{ message: { content: '「这句话反过来也成立吗？」\n解释：……' } }] }),
    );
    const res = await requestAnnotation(CONFIG, annotationInput(), { fetchImpl } as ChatOptions);
    expect(res).toEqual({
      status: 'ok',
      annotation: { text: '这句话反过来也成立吗？', model: 'ann-model', at: expect.any(Number) },
    });
    const body = JSON.parse(String(calls[0]!.init.body)) as { messages: Array<{ content: string }>; max_tokens?: number; temperature?: number };
    expect(body.messages[1]!.content).toContain('今天的笔记正文');
    expect(body.messages[1]!.content).toContain('「上下文」');
    expect(body.max_tokens).toBeUndefined();
    expect(body.temperature).toBeUndefined();
    // 一句话批注关闭思考模式，返回更快
    expect((body as { thinking?: unknown }).thinking).toEqual({ type: 'disabled' });
  });

  it('大模型批注 · 对读：只要求对读类，发送两条卡各 ≤800 字 + 共同标签 + 相关度，不夹带上一条或共享线索', async () => {
    const { calls, fetchImpl } = mockFetch(() => jsonResponse({ choices: [{ message: { content: '两段话哪里互相拉扯？' } }] }));
    const res = await requestAnnotation(
      CONFIG,
      annotationInput({
        content: `甲${'一'.repeat(900)}`,
        sharedClues: ['不该发送'],
        sharedTags: ['读书', '设计'],
        prevContent: '也不该发送',
        pairNoteId: 'n2',
        pairContent: `乙${'二'.repeat(900)}`,
        pairRelation: 68,
      }),
      { fetchImpl } as ChatOptions,
    );
    expect(res.status).toBe('ok');
    const body = JSON.parse(String(calls[0]!.init.body)) as { messages: Array<{ content: string }> };
    const system = body.messages[0]!.content;
    const user = body.messages[1]!.content;
    expect(system).toContain('只做「对读」');
    expect(system).not.toContain('【追问】');
    expect(user).toContain('另一条笔记（只作对读参考');
    expect(user).toContain(`甲${'一'.repeat(799)}`);
    expect(user).not.toContain('一'.repeat(801));
    expect(user).toContain(`乙${'二'.repeat(799)}`);
    expect(user).not.toContain('二'.repeat(801));
    expect(user).toContain('共同标签：#读书、#设计');
    expect(user).toContain('相关度：68%');
    expect(user).not.toContain('不该发送');
    expect(user).not.toContain('也不该发送');
  });

  it('周记批注 v2：3 关键词 + 拉扯 + 一问的 JSON 契约、只发本周有限片段与摘要，不夹带笔记 id 或整条长卡；沉默与非 JSON 按契约处理', async () => {
    const cards = Array.from({ length: 9 }, (_, i) => ({
      id: `secret-id-${i}`,
      content: `第 ${i + 1} 条：${'细'.repeat(260)}`,
      createdAt: new Date(2026, 2, 16 + i, 9).getTime(),
    }));
    const input: WeeklyAnnotationInput = {
      weekKey: '2026-03-16',
      rangeLabel: '3月16日–3月22日',
      weekNoteCount: 9,
      activeDays: 4,
      tags: ['读书', '写作'],
      cards,
      previousAnnotation: '这一周你反复写「慢」。它真的让你更快了吗？',
    };
    const { calls, fetchImpl } = mockFetch(() =>
      jsonResponse({ model: 'week-model', choices: [{ message: { content: '{"keywords":["慢","先跑","节奏"],"tension":"你在「慢」与「先跑」之间来回。","question":"哪一个更像你的节奏？"}' } }] }),
    );
    const res = await requestWeeklyAnnotation(CONFIG, input, { fetchImpl } as ChatOptions);
    expect(res).toEqual({
      status: 'ok',
      annotation: {
        keywords: ['慢', '先跑', '节奏'],
        tension: '你在「慢」与「先跑」之间来回。',
        question: '哪一个更像你的节奏？',
        text: '你在「慢」与「先跑」之间来回。哪一个更像你的节奏？',
        model: 'week-model',
        at: expect.any(Number),
      },
    });
    const body = JSON.parse(String(calls[0]!.init.body)) as { messages: Array<{ content: string }>; thinking?: unknown };
    const system = body.messages[0]!.content;
    const user = body.messages[1]!.content;
    expect(system).toContain('3 个关键词');
    expect(system).toContain('只输出一个 JSON 对象');
    expect(system).not.toContain('四类问法');
    expect(user).toContain('这一周（3月16日–3月22日）：共 9 条笔记，写了 4 天');
    expect(user).toContain('共 9 条，按时间取 8 条，每条只取前 160 字');
    expect(user).toContain('常写标签：#读书、#写作');
    expect(user).not.toContain('secret-id-');
    expect(user).not.toContain('细'.repeat(170));
    expect(user).toContain('上一条周记批注');
    expect(body.thinking).toEqual({ type: 'disabled' });

    const silence = mockFetch(() => jsonResponse({ choices: [{ message: { content: '无' } }] }));
    expect(await requestWeeklyAnnotation(CONFIG, input, { fetchImpl: silence.fetchImpl })).toEqual({ status: 'silence' });
    const single = mockFetch(() => jsonResponse({ choices: [{ message: { content: '这周你到底想快还是想慢？' } }] }));
    expect(await requestWeeklyAnnotation(CONFIG, input, { fetchImpl: single.fetchImpl })).toEqual({
      status: 'error',
      code: 'invalid_output',
    });
  });

  it('大模型批注：空白与只有思考块判为空正文；沉默哨兵与陈述句分别返回 silence / invalid_output', async () => {
    const blank = mockFetch(() => jsonResponse({ choices: [{ message: { content: '   ' } }] }));
    expect(await requestAnnotation(CONFIG, annotationInput(), { fetchImpl: blank.fetchImpl })).toEqual({
      status: 'error',
      code: 'empty_reply',
    });
    const thinkingOnly = mockFetch(() => jsonResponse({ choices: [{ message: { content: '<think>只想不答</think>' } }] }));
    expect(await requestAnnotation(CONFIG, annotationInput(), { fetchImpl: thinkingOnly.fetchImpl })).toEqual({
      status: 'error',
      code: 'empty_reply',
    });
    const silence = mockFetch(() => jsonResponse({ choices: [{ message: { content: '无' } }] }));
    expect(await requestAnnotation(CONFIG, annotationInput(), { fetchImpl: silence.fetchImpl })).toEqual({ status: 'silence' });
    const statement = mockFetch(() => jsonResponse({ choices: [{ message: { content: '这段写得很有洞察力。' } }] }));
    expect(await requestAnnotation(CONFIG, annotationInput(), { fetchImpl: statement.fetchImpl })).toEqual({
      status: 'error',
      code: 'invalid_output',
    });
  });

  it('大模型批注：请求体只携带截断后的最少片段，不整条外发', async () => {
    const { calls, fetchImpl } = mockFetch(() => jsonResponse({ choices: [{ message: { content: '这句反过来也成立吗？' } }] }));
    await requestAnnotation(CONFIG, annotationInput({ content: `${'甲'.repeat(900)}${'乙'.repeat(900)}`, prevContent: '上'.repeat(400) }), {
      fetchImpl,
    });
    const body = JSON.parse(String(calls[0]!.init.body)) as { messages: Array<{ content: string }> };
    const user = body.messages[1]!.content;
    expect(user.length).toBeLessThan(1700);
    expect(user).toContain('中略');
    expect(user).not.toContain('乙'.repeat(450));
    expect(user).not.toContain('上'.repeat(300));
  });

  it('认知地图解读：提取 JSON、校验高地命名并按地图结构回传', async () => {
    const map = buildCognitiveMap(NOTES, NOW);
    const { calls, fetchImpl } = mockFetch(() =>
      jsonResponse({
        model: 'map-model',
        choices: [
          {
            message: {
              content: `好的：\n\`\`\`json\n${JSON.stringify({
                names: { [map.regions[0]!.id]: '读写之间', 'unknown:id': '丢弃' },
                reading: '你的笔记正在形成两片高地。',
              })}\n\`\`\``,
            },
          },
        ],
      }),
    );
    const res = await requestMapInsight(CONFIG, map, new Map(), { fetchImpl });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.model).toBe('map-model');
      expect(res.value.reading).toBe('你的笔记正在形成两片高地。');
      expect(res.value.names).toEqual({ [map.regions[0]!.id]: '读写之间' });
    }
    const body = JSON.parse(String(calls[0]!.init.body)) as { messages: Array<{ content: string }> };
    expect(body.messages[0]!.content).toContain('只输出 JSON');
  });

  it('认知地图解读：模型没按 JSON 回复时判为无效输出；思考块不阻碍 JSON 提取', async () => {
    const map = buildCognitiveMap(NOTES, NOW);
    const { fetchImpl } = mockFetch(() => jsonResponse({ choices: [{ message: { content: '不是 JSON' } }] }));
    const res = await requestMapInsight(CONFIG, map, new Map(), { fetchImpl });
    expect(res).toEqual({ ok: false, code: 'invalid_output' });
    const withThink = mockFetch(() =>
      jsonResponse({
        choices: [{ message: { content: `<think>想想怎么命名</think>\n${JSON.stringify({ names: {}, reading: '思考后给出的解读。' })}` } }],
      }),
    );
    expect(await requestMapInsight(CONFIG, map, new Map(), { fetchImpl: withThink.fetchImpl })).toMatchObject({
      ok: true,
      value: { reading: '思考后给出的解读。' },
    });
  });
});