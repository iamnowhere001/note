import { describe, expect, it } from 'vitest';
import {
  buildChatBody,
  extractJsonObject,
  llmHttpError,
  parseChatPayload,
  parseChatResponse,
  parseLlmJsonObject,
  stripReasoningText,
  type LlmMessage,
} from './llm.ts';

const MESSAGES: LlmMessage[] = [
  { role: 'system', content: '克制一点' },
  { role: 'user', content: '正文' },
];

describe('大模型客户端纯逻辑：请求体、响应解析、错误分类与 JSON 提取（ADR-0032）', () => {
  it('请求体为非流式 OpenAI 兼容结构，按需带 temperature 与 max_tokens', () => {
    expect(buildChatBody('demo-model', MESSAGES)).toEqual({ model: 'demo-model', messages: MESSAGES, stream: false });
    expect(buildChatBody('demo-model', MESSAGES, { temperature: 0.4, maxTokens: 120 })).toEqual({
      model: 'demo-model',
      messages: MESSAGES,
      stream: false,
      temperature: 0.4,
      max_tokens: 120,
    });
    // 显式思考开关映射为 OpenAI 兼容的 thinking 字段
    expect(buildChatBody('deepseek-flash', MESSAGES, { thinking: false })).toMatchObject({
      thinking: { type: 'disabled' },
    });
    expect(buildChatBody('deepseek-flash', MESSAGES, { thinking: true })).toMatchObject({
      thinking: { type: 'enabled' },
    });
    expect(buildChatBody('demo-model', MESSAGES)).not.toHaveProperty('thinking');
    // 不修改调用方传入的消息数组
    expect(MESSAGES[0]!.content).toBe('克制一点');
  });

  it('响应解析兼容字符串内容、分段数组与旧式 text；空内容与坏结构判为无效输出', () => {
    const plain = parseChatResponse(
      { model: 'demo-model', choices: [{ message: { content: '  一句批注  ' } }], usage: { prompt_tokens: 12, total_tokens: 20 } },
      'fallback',
    );
    expect(plain).toEqual({
      ok: true,
      text: '一句批注',
      model: 'demo-model',
      usage: { promptTokens: 12, totalTokens: 20 },
    });
    const parts = parseChatResponse(
      { choices: [{ message: { content: [{ type: 'text', text: '分段' }, { type: 'text', text: '内容' }] } }] },
      'fallback-model',
    );
    expect(parts).toMatchObject({ ok: true, text: '分段内容', model: 'fallback-model' });
    const legacy = parseChatResponse({ choices: [{ text: '旧式文本' }] }, null);
    expect(legacy).toMatchObject({ ok: true, text: '旧式文本', model: null });
    // 推理模型/思考块：<think> 包起来的内容会被去掉，只留最终回答
    const think = parseChatResponse(
      { choices: [{ message: { content: '<think>先想一想，这句怎么问更好</think>\n\n- 这句反过来还成立吗？' } }] },
      'reasoner',
    );
    expect(think).toMatchObject({ ok: true, text: '- 这句反过来还成立吗？', model: 'reasoner' });
    expect(stripReasoningText('<thinking>只有思考，没有正文')).toBe('');
    expect(stripReasoningText('前文 <think>思考</think> 后文')).toBe('前文  后文');
    // 坏结构 / 空正文 / 截断分别给出可区分的错误码
    expect(parseChatResponse(null)).toEqual({ ok: false, code: 'bad_response' });
    expect(parseChatResponse({ choices: [] })).toEqual({ ok: false, code: 'bad_response' });
    expect(parseChatResponse({ choices: [{ message: { content: '   ' } }] })).toEqual({ ok: false, code: 'empty_reply' });
    expect(parseChatResponse({ choices: [{ message: { content: '' }, finish_reason: 'length' }] })).toEqual({
      ok: false,
      code: 'truncated',
    });
    expect(parseChatResponse({ choices: [{ message: { content: [{ type: 'image' }] } }] })).toEqual({
      ok: false,
      code: 'empty_reply',
    });
    expect(parseChatResponse({ choices: [{ message: { content: '<think>只有思考</think>' } }] })).toEqual({
      ok: false,
      code: 'empty_reply',
    });
  });

  it('响应正文解析兼容标准 JSON、SSE 分片（网关忽略 stream:false）、夹带说明的 JSON 与非 JSON 页面', () => {
    expect(parseChatPayload('{"choices":[{"message":{"content":"ok"}}]}')).toEqual({
      choices: [{ message: { content: 'ok' } }],
    });
    const sse = [
      'data: {"model":"m","choices":[{"delta":{"content":"连接"},"finish_reason":null}]}',
      'data: {"model":"m","choices":[{"delta":{"content":"正常"},"finish_reason":"stop"}]}',
      'data: [DONE]',
    ].join('\n');
    expect(parseChatPayload(sse)).toEqual({
      model: 'm',
      choices: [{ message: { content: '连接正常' }, finish_reason: 'stop' }],
    });
    expect(parseChatPayload('说明：{"choices":[{"message":{"content":"夹带"}}]} 完')).toEqual({
      choices: [{ message: { content: '夹带' } }],
    });
    expect(parseChatPayload('<html><body>gateway</body></html>')).toBeNull();
    expect(parseChatPayload('   ')).toBeNull();
  });

  it('HTTP 状态映射到分类码，不把原始响应体当用户文案', () => {
    expect(llmHttpError(401)).toEqual({ ok: false, code: 'auth', status: 401 });
    expect(llmHttpError(403).code).toBe('auth');
    expect(llmHttpError(404).code).toBe('not_found');
    expect(llmHttpError(400).code).toBe('bad_request');
    expect(llmHttpError(408).code).toBe('timeout');
    expect(llmHttpError(429).code).toBe('rate_limit');
    expect(llmHttpError(500).code).toBe('server');
    expect(llmHttpError(503).code).toBe('server');
    expect(llmHttpError(418)).toEqual({ ok: false, code: 'http', status: 418 });
  });

  it('JSON 提取容忍代码块、前后说明与字符串内的花括号；无对象或坏 JSON 返回 null', () => {
    expect(extractJsonObject('{"names":{"tag:读书":"读写之间"},"reading":"两片高地"}')).toEqual({
      names: { 'tag:读书': '读写之间' },
      reading: '两片高地',
    });
    expect(extractJsonObject('好的：\n```json\n{"reading":"引号里有 } 和 { 也不打断"}\n```\n以上')).toEqual({
      reading: '引号里有 } 和 { 也不打断',
    });
    expect(extractJsonObject('没有 JSON')).toBeNull();
    expect(extractJsonObject('{bad json}')).toBeNull();
    expect(extractJsonObject('[1,2,3]')).toBeNull();
    expect(extractJsonObject('{"unclosed": 1')).toBeNull();
  });

  it('模型回复 JSON 解析先去思考块与代码围栏，再取第一个配对对象', () => {
    const raw = '<think>先想想 {不要选这个}</think>\n```json\n{"ok":true,"note":"引号里 } 与 { 不打断"}\n```\n以上';
    expect(parseLlmJsonObject(raw)).toEqual({ ok: true, note: '引号里 } 与 { 不打断' });
    expect(parseLlmJsonObject('前面没有对象')).toBeNull();
    expect(parseLlmJsonObject('[1,2,3]')).toBeNull();
    expect(parseLlmJsonObject('{"unclosed": 1')).toBeNull();
  });

  });