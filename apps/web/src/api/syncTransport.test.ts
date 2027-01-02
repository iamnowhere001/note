import { afterEach, describe, expect, it, vi } from 'vitest';
import { httpTransport } from './api.ts';
import { SNAPSHOT_TIMEOUT_MS, SYNC_TIMEOUT_MS } from './http.ts';

const LIMITS = { push: 3, pull: 50 };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('httpTransport：单往返同步端点', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('同步与快照请求都带超时信号：同步 20s、快照 30s，弱网不会让 syncing 永久卡住', async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
    const signals: Array<AbortSignal | null | undefined> = [];
    vi.stubGlobal('fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
      signals.push(init?.signal);
      return jsonResponse({ results: [], changes: [], nextCursor: 3, hasMore: false, minCursor: 0, limits: LIMITS });
    });
    const http = httpTransport('https://note.test');
    await http.sync('dev-12345678', [], 3, 50);
    await http.snapshot(null, 100);
    expect(signals).toHaveLength(2);
    for (const s of signals) expect(s).toBeInstanceOf(AbortSignal);
    expect(timeoutSpy).toHaveBeenCalledWith(SYNC_TIMEOUT_MS);
    expect(timeoutSpy).toHaveBeenCalledWith(SNAPSHOT_TIMEOUT_MS);
    timeoutSpy.mockRestore();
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

  it('文档域能力协商：sync 透传 entities，snapshot 带 entities / kbAfter / docsAfter（ADR-0066 修复对账前提）', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return jsonResponse({ results: [], changes: [], nextCursor: 3, hasMore: false, minCursor: 0, limits: LIMITS });
    });
    const http = httpTransport('https://note.test');
    await http.sync('dev-12345678', [], 3, 50, ['note', 'setting', 'kb', 'doc']);
    expect(JSON.parse(String(calls[0]!.init?.body))).toMatchObject({ entities: ['note', 'setting', 'kb', 'doc'] });

    await http.snapshot(null, 100, { entities: ['kb', 'doc'], kbAfter: 'kb-1', docsAfter: 'doc-2' });
    expect(calls[1]!.url).toBe('https://note.test/api/v1/sync/snapshot?limit=100&entities=kb%2Cdoc&kbAfter=kb-1&docsAfter=doc-2');
    await http.snapshot('doc-9', 100);
    expect(calls[2]!.url).toBe('https://note.test/api/v1/sync/snapshot?limit=100&after=doc-9');
  });

  it('未升级的 Worker 没有 /api/v1/sync（404）→ 回退为旧 push + pull 并合并响应', async () => {
    const urls: string[] = [];
    const mutation = {
      mutationId: '019e2a4d-6f3a-7b1c-8d9e-000000000001',
      type: 'note.put' as const,
      noteId: '019e2a4d-6f3a-7b1c-8d9e-000000000002',
      baseRev: 0,
      editSeq: 1,
      payload: { content: '离线笔记', createdAt: 1, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] },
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