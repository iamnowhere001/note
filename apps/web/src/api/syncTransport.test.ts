import { afterEach, describe, expect, it, vi } from 'vitest';
import { httpTransport } from './api.ts';

const LIMITS = { push: 3, pull: 50 };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('httpTransport：单往返同步端点', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('走 POST /api/v1/sync，请求体包含 deviceId / after / limit / mutations', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return jsonResponse({ results: [], changes: [], nextCursor: 3, hasMore: false, minCursor: 0, limits: LIMITS });
    });
    const res = await httpTransport('https://note.test').sync('dev-12345678', [], 3, 50);
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://note.test/api/v1/sync');
    expect(calls[0]!.init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0]!.init?.body))).toMatchObject({ deviceId: 'dev-12345678', after: 3, limit: 50, mutations: [] });
  });

  it('未升级的 Worker 没有 /api/v1/sync（404）→ 回退为旧 push + pull 并合并响应', async () => {
    const urls: string[] = [];
    const mutation = {
      mutationId: '019e2a4d-6f3a-7b1c-8d9e-000000000001',
      type: 'note.put' as const,
      noteId: '019e2a4d-6f3a-7b1c-8d9e-000000000002',
      baseRev: 0,
      editSeq: 1,
      payload: { content: '离线卡片', createdAt: 1, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] },
    };
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.endsWith('/api/v1/sync')) return jsonResponse({ error: 'not_found', message: 'no route' }, 404);
      if (url.endsWith('/api/v1/sync/push')) {
        return jsonResponse({ results: [{ mutationId: mutation.mutationId, status: 'applied' }], cursor: 1, limits: LIMITS });
      }
      if (url.includes('/api/v1/sync/pull')) {
        return jsonResponse({ changes: [], nextCursor: 1, hasMore: false, minCursor: 0, limits: LIMITS });
      }
      throw new Error(`unexpected request: ${url}`);
    });
    const res = await httpTransport('https://note.test').sync('dev-12345678', [mutation], 0, 50);
    expect(res.status).toBe(200);
    expect(urls).toEqual([
      'https://note.test/api/v1/sync',
      'https://note.test/api/v1/sync/push',
      'https://note.test/api/v1/sync/pull?after=0&limit=50',
    ]);
    expect(res.body).toMatchObject({
      results: [{ mutationId: mutation.mutationId, status: 'applied' }],
      changes: [],
      nextCursor: 1,
      hasMore: false,
    });
  });
});