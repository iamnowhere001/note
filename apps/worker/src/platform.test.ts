import { describe, expect, it } from 'vitest';
import { hashPassword, isPasswordHash, verifyPassword } from './password.ts';
import worker, { runScheduled } from './index.ts';
import { login, makeHarness, PNG_BYTES, setupOwner } from './test/harness.ts';
import { rawGet } from './test/node-d1.ts';
import { sha256Hex } from './util.ts';

const DAY = 24 * 60 * 60 * 1000;

describe('服务端密码哈希（M39-01 / ADR-0025）', () => {
  it('PBKDF2-SHA256 哈希带随机盐且可校验；错误密码与旧版十六进制哈希均拒绝', async () => {
    const a = await hashPassword('correct horse battery staple');
    const b = await hashPassword('correct horse battery staple');
    expect(a.hash.startsWith('pbkdf2-sha256$100000$')).toBe(true);
    expect(isPasswordHash(a.hash)).toBe(true);
    expect(a.hash).not.toBe(b.hash); // 随机盐
    expect(a.hash).not.toContain('correct horse');
    expect(await verifyPassword('correct horse battery staple', a.hash)).toBe(true);
    expect(await verifyPassword('wrong password 123', a.hash)).toBe(false);
    expect(isPasswordHash('a'.repeat(64))).toBe(false);
    expect(await verifyPassword('any password here', 'a'.repeat(64))).toBe(false);
  });
});

describe('维护 Cron 化（M38-01）', () => {
  it('scheduled handler 自动迁移并执行一步维护（tombstones / changes / 配对链接）', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-mac-0001');
    const id = crypto.randomUUID();
    await h.request('/api/v1/sync/push', {
      method: 'POST',
      token: a.token,
      body: JSON.stringify({
        deviceId: a.deviceId,
        mutations: [
          {
            mutationId: crypto.randomUUID(),
            type: 'note.put',
            noteId: id,
            baseRev: 0,
            editSeq: 1,
            payload: { content: '将被清理', createdAt: h.now, pinned: false, deletedAt: h.now, conflictOf: null, attachmentIds: [] },
          },
        ],
      }),
    });
    await h.request('/api/v1/pair/start', { method: 'POST', token: a.token });
    h.advance(31 * DAY);
    const pending: Promise<unknown>[] = [];
    worker.scheduled({}, h.env, { waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
    expect(rawGet(h.db, 'SELECT id FROM notes WHERE id = ?', id)).toBeUndefined();
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM pair_tokens')?.n).toBe(0);
    // 再跑一次仍是幂等的
    await runScheduled(h.env);
  });
});

describe('空间用量 / 健康信息 / 鉴权参数', () => {
  it('GET /api/v1/usage：需要登录，返回卡片数、附件字节数与估算用量', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-mac-0001');
    expect((await h.request('/api/v1/usage')).status).toBe(401);
    const imgId = crypto.randomUUID();
    const sha = await sha256Hex(PNG_BYTES);
    await h.request(`/api/v1/files/${imgId}?kind=orig`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': sha },
      body: PNG_BYTES,
    });
    await h.request('/api/v1/sync/push', {
      method: 'POST',
      token: a.token,
      body: JSON.stringify({
        deviceId: a.deviceId,
        mutations: [
          {
            mutationId: crypto.randomUUID(),
            type: 'note.put',
            noteId: crypto.randomUUID(),
            baseRev: 0,
            editSeq: 1,
            payload: { content: '带图', createdAt: h.now, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [imgId] },
          },
        ],
      }),
    });
    const res = await h.request('/api/v1/usage', { token: a.token });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ notes: 1, deletedNotes: 0, attachments: 1, limitBytes: 5 * 1024 * 1024 * 1024 });
    expect(body.attachmentBytes).toBeGreaterThanOrEqual(PNG_BYTES.length);
    expect(body.approxDbBytes).toBeGreaterThanOrEqual(PNG_BYTES.length);
    expect(typeof body.freeTierNote).toBe('string');

    const kbId = crypto.randomUUID();
    const content = '字'.repeat(2000);
    const docPush = await h.request('/api/v1/sync/push', {
      method: 'POST',
      token: a.token,
      body: JSON.stringify({
        deviceId: a.deviceId,
        mutations: [
          {
            mutationId: crypto.randomUUID(),
            type: 'kb.put',
            kbId,
            baseRev: 0,
            editSeq: 1,
            payload: { title: '资料库', description: '描述内容', icon: null, sortOrder: 1024, pinned: false, createdAt: h.now, deletedAt: null },
          },
          {
            mutationId: crypto.randomUUID(),
            type: 'doc.put',
            docId: crypto.randomUUID(),
            baseRev: 0,
            editSeq: 1,
            payload: {
              kbId,
              parentId: null,
              title: '长文档',
              content,
              icon: null,
              sortOrder: 1024,
              pinned: false,
              createdAt: h.now,
              deletedAt: null,
              conflictOf: null,
              attachmentIds: [],
            },
          },
        ],
      }),
    });
    expect(docPush.status).toBe(200);
    const after = (await (await h.request('/api/v1/usage', { token: a.token })).json()) as Record<string, number>;
    expect(after.approxDbBytes! - (body.approxDbBytes as number)).toBeGreaterThanOrEqual(new TextEncoder().encode(content).length);
  });

  it('health 带 runtime 与 region（request.cf.colo 映射）；登录设备列表不泄露密码哈希', async () => {
    const h = await makeHarness();
    const req = new Request('https://note.test/api/v1/health');
    Object.defineProperty(req, 'cf', { value: { colo: 'HKG' } });
    const res = await h.app.fetch(req, h.env);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ runtime: 'worker+d1', region: '亚太', needsSetup: true });
    const plain = (await (await h.request('/api/v1/health')).json()) as Record<string, unknown>;
    expect(plain.region).toBe('未知');

    const a = await setupOwner(h, 'dev-mac-0001');
    await login(h, 'dev-web-0002');
    const devices = (await (await h.request('/api/v1/devices', { token: a.token })).json()) as { devices: Array<Record<string, unknown>> };
    expect(JSON.stringify(devices)).not.toContain('pbkdf2');
  });
});