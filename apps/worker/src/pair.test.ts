import { beforeAll, describe, expect, it } from 'vitest';
import { login, makeHarness, setupOwner, type Harness } from './test/harness.ts';
import { rawGet } from './test/node-d1.ts';

const MIN = 60 * 1000;

describe('一次性配对链接（M35-01 / ADR-0024）', () => {
  let h: Harness;
  let a: { token: string; deviceId: string };

  beforeAll(async () => {
    h = await makeHarness();
    a = await setupOwner(h, 'dev-mac-0001');
  });

  it('生成：默认 10 分钟有效；库中只存哈希；每设备每分钟限 1 个', async () => {
    const res = await h.request('/api/v1/pair/start', { method: 'POST', token: a.token });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string; link: string; expiresAt: number };
    expect(body.token.startsWith('note_pair_')).toBe(true);
    expect(body.link).toBe(`https://note.test/pair#${encodeURIComponent(body.token)}`);
    expect(body.expiresAt).toBe(h.now + 10 * MIN);
    const row = rawGet<{ token_hash: string }>(h.db, 'SELECT token_hash FROM pair_tokens LIMIT 1');
    expect(row?.token_hash).not.toContain(body.token);
    expect(row?.token_hash).toMatch(/^[0-9a-f]{64}$/);

    const again = await h.request('/api/v1/pair/start', { method: 'POST', token: a.token });
    expect(again.status).toBe(429);
    expect(await again.json()).toMatchObject({ error: 'rate_limited' });
  });

  it('/pair 落地页：CSP nonce、读取 URL 片段并调用 claim 接口', async () => {
    const page = await h.app.fetch(new Request('https://note.test/pair'), h.env);
    expect(page.status).toBe(200);
    expect(page.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(page.headers.get('content-security-policy')).toContain('nonce-');
    const html = await page.text();
    expect(html).toContain('连接这台设备');
    expect(html).toContain("fetch('/api/v1/pair/claim'");
    expect(html).toContain("location.hash.slice(1)");
  });

  it('认领：桌面渠道换取 Bearer 会话且立即可用；同一链接第二次认领失败', async () => {
    h.advance(2 * MIN);
    const start = (await (await h.request('/api/v1/pair/start', { method: 'POST', token: a.token })).json()) as {
      token: string;
      link: string;
    };
    const token = start.link.split('#')[1]!;
    const claim = await h.request('/api/v1/pair/claim', {
      method: 'POST',
      body: JSON.stringify({
        token: decodeURIComponent(token),
        device: { id: 'dev-new-0002', name: '新 Mac', platform: 'desktop' },
        channel: 'desktop',
      }),
    });
    expect(claim.status).toBe(200);
    const body = (await claim.json()) as { token: string; deviceId: string };
    expect(body.deviceId).toBe('dev-new-0002');
    const me = await h.request('/api/v1/me', { token: body.token });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ email: 'owner@example.com', device: { id: 'dev-new-0002' } });

    const reused = await h.request('/api/v1/pair/claim', {
      method: 'POST',
      body: JSON.stringify({
        token: decodeURIComponent(token),
        device: { id: 'dev-new-0003', name: '再来一台', platform: 'desktop' },
      }),
    });
    expect(reused.status).toBe(400);
    expect(await reused.json()).toMatchObject({ error: 'pair_invalid' });
  });

  it('Web 渠道：写 HttpOnly Cookie、响应体不返回 token', async () => {
    h.advance(2 * MIN);
    const start = (await (await h.request('/api/v1/pair/start', { method: 'POST', token: a.token })).json()) as {
      token: string;
    };
    const claim = await h.request('/api/v1/pair/claim', {
      method: 'POST',
      body: JSON.stringify({
        token: start.token,
        device: { id: 'dev-web-0004', name: 'Safari', platform: 'web' },
        channel: 'web',
      }),
    });
    expect(claim.status).toBe(200);
    const body = (await claim.json()) as Record<string, unknown>;
    expect(body.token).toBeUndefined();
    const cookie = claim.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('note_session=');
    expect(cookie).toContain('HttpOnly');
    const sessionToken = /note_session=([^;]+)/.exec(cookie)![1]!;
    expect((await h.request('/api/v1/me', { headers: { cookie: `note_session=${sessionToken}` } })).status).toBe(200);
  });

  it('过期 / 被新链接作废的链接都返回统一的失效提示', async () => {
    h.advance(2 * MIN);
    const first = (await (await h.request('/api/v1/pair/start', { method: 'POST', token: a.token })).json()) as { token: string };
    h.advance(2 * MIN);
    const second = (await (await h.request('/api/v1/pair/start', { method: 'POST', token: a.token })).json()) as { token: string };
    const claim = (token: string) =>
      h.request('/api/v1/pair/claim', {
        method: 'POST',
        body: JSON.stringify({ token, device: { id: 'dev-exp-0005', name: 'X', platform: 'desktop' } }),
      });
    const invalidated = await claim(first.token);
    expect(invalidated.status).toBe(400);
    expect(await invalidated.json()).toMatchObject({ message: '这个连接链接已失效或已被使用，请在原设备上重新生成。' });

    h.advance(11 * MIN);
    const expired = await claim(second.token);
    expect(expired.status).toBe(400);
    expect(await expired.json()).toMatchObject({ error: 'pair_invalid' });
  });

  it('免鉴权 claim 按 IP 限流（每分钟 20 次）', async () => {
    const iso = await makeHarness();
    const tryClaim = () =>
      iso.request('/api/v1/pair/claim', {
        method: 'POST',
        body: JSON.stringify({ token: 'note_pair_' + 'x'.repeat(40), device: { id: 'dev-rl-0006', name: 'X', platform: 'desktop' } }),
      });
    for (let i = 0; i < 20; i += 1) expect((await tryClaim()).status).toBe(400);
    const blocked = await tryClaim();
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ error: 'rate_limited' });
    iso.advance(MIN);
    expect((await tryClaim()).status).toBe(400);
  });

  it('配对页面走通后设备出现在设备列表；配对会话同样受设备撤销控制', async () => {
    const h2 = await makeHarness();
    const owner = await setupOwner(h2, 'dev-owner-0001');
    const start = (await (await h2.request('/api/v1/pair/start', { method: 'POST', token: owner.token })).json()) as { token: string };
    const claimed = (await (
      await h2.request('/api/v1/pair/claim', {
        method: 'POST',
        body: JSON.stringify({ token: start.token, device: { id: 'dev-paired-0002', name: 'Paired', platform: 'desktop' }, channel: 'desktop' }),
      })
    ).json()) as { token: string };
    const devices = (await (await h2.request('/api/v1/devices', { token: owner.token })).json()) as { devices: Array<{ id: string }> };
    expect(devices.devices.some((d) => d.id === 'dev-paired-0002')).toBe(true);
    expect((await h2.request('/api/v1/devices/dev-paired-0002', { method: 'DELETE', token: owner.token })).status).toBe(200);
    expect((await h2.request('/api/v1/me', { token: claimed.token })).status).toBe(401);
    expect((await login(h2, 'dev-x-0003')).token.length).toBeGreaterThan(20);
  });
});