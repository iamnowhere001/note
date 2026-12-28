import { beforeAll, describe, expect, it } from 'vitest';
import { OWNER_PASSWORD, makeHarness, setupOwner, type Harness } from './test/harness.ts';

const MIN = 60 * 1000;

function loginReq(h: Harness, ip: string, password: string, deviceId = 'dev-login-01'): Promise<Response> {
  return h.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'cf-connecting-ip': ip },
    body: JSON.stringify({
      email: 'owner@example.com',
      password,
      device: { id: deviceId, name: '测试设备', platform: 'web' },
      channel: 'desktop',
    }),
  });
}

describe('登录失败限流（ADR-0062）', () => {
  let h: Harness;

  beforeAll(async () => {
    h = await makeHarness();
    await setupOwner(h);
  });

  it('同一 IP 连续 10 次密码错误后第 11 次返回 429 与 Retry-After，窗口过期后恢复', async () => {
    for (let i = 0; i < 10; i += 1) {
      const res = await loginReq(h, '203.0.113.1', 'wrong password 123', `dev-fail-${i}`);
      expect(res.status).toBe(401);
    }
    const blocked = await loginReq(h, '203.0.113.1', OWNER_PASSWORD, 'dev-blocked');
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ error: 'rate_limited', retryAfter: 15 * 60 });
    expect(blocked.headers.get('retry-after')).toBe(String(15 * 60));

    // 其他 IP 不受影响
    const other = await loginReq(h, '203.0.113.2', OWNER_PASSWORD, 'dev-other');
    expect(other.status).toBe(200);

    // 窗口过半后仍拦截并给出剩余秒数
    h.advance(10 * MIN);
    const halfway = await loginReq(h, '203.0.113.1', OWNER_PASSWORD, 'dev-half');
    expect(halfway.status).toBe(429);
    expect(((await halfway.json()) as { retryAfter: number }).retryAfter).toBe(5 * 60);

    // 窗口过期后正确密码可登录，计数清零
    h.advance(5 * MIN + 1);
    const ok = await loginReq(h, '203.0.113.1', OWNER_PASSWORD, 'dev-ok-0001');
    expect(ok.status).toBe(200);
    const after = await loginReq(h, '203.0.113.1', 'wrong password 123', 'dev-after');
    expect(after.status).toBe(401);
  });

  it('成功登录清零失败计数；格式错误（400）不计入失败', async () => {
    const ip = '203.0.113.3';
    for (let i = 0; i < 9; i += 1) {
      expect((await loginReq(h, ip, 'wrong password 123', `dev-clear-${i}`)).status).toBe(401);
    }
    const malformed = await h.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'cf-connecting-ip': ip },
      body: JSON.stringify({ email: 'owner@example.com' }),
    });
    expect(malformed.status).toBe(400);
    expect((await loginReq(h, ip, OWNER_PASSWORD, 'dev-clear-ok')).status).toBe(200);
    // 清零后再失败 10 次才会再次被限流
    for (let i = 0; i < 10; i += 1) {
      expect((await loginReq(h, ip, 'wrong password 123', `dev-again-${i}`)).status).toBe(401);
    }
    expect((await loginReq(h, ip, OWNER_PASSWORD, 'dev-again-blocked')).status).toBe(429);
  });
});
