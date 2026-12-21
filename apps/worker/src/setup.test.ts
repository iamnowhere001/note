import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SERVER_MIGRATIONS } from '@note/db';
import { ensureSchema, resetSchemaCacheForTest } from './migrate.ts';
import { setupOwner } from './test/harness.ts';
import { makeHarness } from './test/harness.ts';
import { NodeD1 } from './test/node-d1.ts';

const DEPLOYED = 1_766_100_000_000;

describe('Worker 自迁移（一键部署不需要外部迁移命令）', () => {
  it('空库首次请求自动建全部表并可完成初始化', async () => {
    const db = new NodeD1(); // 未 migrate：模拟全新 D1
    const h = await makeHarness();
    // 换一个干净 DB / 环境，模拟按钮部署后的首次访问
    Object.assign(h.env, { DB: db, FILES: undefined, SETUP_TOKEN: undefined, deployedAt: DEPLOYED });
    h.setNow(DEPLOYED + 1000);
    resetSchemaCacheForTest(db);
    const health = await h.request('/api/v1/health');
    expect(health.status).toBe(200);
    const body = (await health.json()) as Record<string, unknown>;
    expect(body.needsSetup).toBe(true);
    const migrated = db.db.prepare('SELECT name FROM d1_migrations ORDER BY id').all() as Array<{ name: string }>;
    expect(migrated.map((r) => r.name)).toEqual([
      '0001_init.sql',
      '0002_api_tokens.sql',
      '0003_passkeys.sql',
      '0004_time_capsule.sql',
      '0005_d1_storage_and_setup.sql',
    ]);
    // 再请求一次不重复执行（幂等）
    expect((await h.request('/api/v1/health')).status).toBe(200);
    ensureSchema(db);
  });

  it('apps/worker/migrations 文件与 SERVER_MIGRATIONS 逐条一致', async () => {
    const files = ['0001_init.sql', '0002_api_tokens.sql', '0003_passkeys.sql', '0004_time_capsule.sql', '0005_d1_storage_and_setup.sql'];
    for (const [i, file] of files.entries()) {
      const sql = readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8').trim();
      expect(SERVER_MIGRATIONS[i]?.sql.trim()).toBe(sql);
    }
  });
});

describe('部署后 60 分钟内「设置这台服务器」', () => {
  async function claimHarness() {
    const h = await makeHarness({ files: false });
    delete h.env.SETUP_TOKEN;
    h.env.deployedAt = DEPLOYED;
    h.setNow(DEPLOYED + 60_000);
    return h;
  }

  it('status 可认领；claim 生成连接链接且只成功一次；用该令牌可完成初始化', async () => {
    const h = await claimHarness();
    const st = (await (await h.request('/api/v1/setup/status')).json()) as Record<string, unknown>;
    expect(st).toMatchObject({ needsSetup: true, canClaim: true, mode: 'claim' });

    const claim = await h.request('/api/v1/setup/claim', { method: 'POST' });
    expect(claim.status).toBe(200);
    const data = (await claim.json()) as { token: string; link: string };
    expect(data.token.startsWith('note_setup_')).toBe(true);
    expect(data.link).toBe(`https://note.test/#setup=${encodeURIComponent(data.token)}`);

    const again = await h.request('/api/v1/setup/claim', { method: 'POST' });
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ error: 'already_claimed' });
    const after = (await (await h.request('/api/v1/setup/status')).json()) as Record<string, unknown>;
    expect(after).toMatchObject({ needsSetup: true, canClaim: false, mode: 'claimed' });

    const wrong = await h.request('/api/v1/auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        setupToken: 'wrong-token',
        email: 'owner@example.com',
        salt: 'c2FsdHNhbHRzYWx0c2FsdA==',
        kdf: '{}',
        authKey: 'a'.repeat(40),
        device: { id: 'dev-desktop-01', name: 'Mac', platform: 'macos' },
      }),
    });
    expect(wrong.status).toBe(403);

    const ok = await h.request('/api/v1/auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        setupToken: data.token,
        email: 'owner@example.com',
        salt: 'c2FsdHNhbHRzYWx0c2FsdA==',
        kdf: '{}',
        authKey: 'a'.repeat(40),
        device: { id: 'dev-desktop-01', name: 'Mac', platform: 'macos' },
      }),
    });
    expect(ok.status).toBe(200);
    const ready = (await (await h.request('/api/v1/setup/status')).json()) as Record<string, unknown>;
    expect(ready).toMatchObject({ needsSetup: false, canClaim: false, mode: 'ready' });
  });

  it('超过 60 分钟或未部署时间：不能认领，提示手动配置 SETUP_TOKEN', async () => {
    const h = await claimHarness();
    h.setNow(DEPLOYED + 61 * 60 * 1000);
    const st = (await (await h.request('/api/v1/setup/status')).json()) as Record<string, unknown>;
    expect(st).toMatchObject({ needsSetup: true, canClaim: false, mode: 'expired' });
    const claim = await h.request('/api/v1/setup/claim', { method: 'POST' });
    expect(claim.status).toBe(409);
    expect(await claim.json()).toMatchObject({ error: 'window_expired' });
    delete h.env.deployedAt;
    resetSchemaCacheForTest(h.db);
    const noTime = (await (await h.request('/api/v1/setup/status')).json()) as Record<string, unknown>;
    expect(noTime).toMatchObject({ mode: 'expired', canClaim: false });
  });

  it('配置了 SETUP_TOKEN 机密时只接受机密，不走网页认领', async () => {
    const h = await makeHarness({ files: false });
    h.env.deployedAt = DEPLOYED;
    h.setNow(DEPLOYED + 1000);
    const st = (await (await h.request('/api/v1/setup/status')).json()) as Record<string, unknown>;
    expect(st).toMatchObject({ needsSetup: true, canClaim: false, mode: 'secret' });
    const claim = await h.request('/api/v1/setup/claim', { method: 'POST' });
    expect(claim.status).toBe(409);
    expect(await claim.json()).toMatchObject({ error: 'secret_required' });
    const page = await h.app.fetch(new Request('https://note.test/setup'), h.env);
    expect(await page.text()).toContain("location.href = '/app#setup='");
    await setupOwner(h);
  });

  it('/setup 页面：未初始化时给出「设置这台服务器」按钮，已初始化后引导打开应用；根路径按状态跳转', async () => {
    const h = await claimHarness();
    const page = await h.app.fetch(new Request('https://note.test/setup'), h.env);
    expect(page.status).toBe(200);
    expect(page.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(page.headers.get('referrer-policy')).toBe('no-referrer');
    const html = await page.text();
    expect(html).toContain('设置这台服务器');
    expect(html).not.toContain('http://');
    // 根路径 302 后浏览器继承的 #setup= 片段会转交 SPA 入口 /app（/setup 自身不加载应用）
    expect(html).toContain("location.replace('/app' + location.hash)");
    const root = await h.app.fetch(new Request('https://note.test/'), h.env);
    expect(root.status).toBe(302);
    expect(root.headers.get('location')).toBe('/setup');
    const claim = await h.request('/api/v1/setup/claim', { method: 'POST' });
    const { token } = (await claim.json()) as { token: string };
    await h.request('/api/v1/auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        setupToken: token,
        email: 'owner@example.com',
        salt: 'c2FsdHNhbHRzYWx0c2FsdA==',
        kdf: '{}',
        authKey: 'a'.repeat(40),
        device: { id: 'dev-desktop-01', name: 'Mac', platform: 'macos' },
      }),
    });
    const done = await h.app.fetch(new Request('https://note.test/setup'), h.env);
    expect(await done.text()).toContain('已经设置好了');
    const root2 = await h.app.fetch(new Request('https://note.test/'), h.env);
    // 跳 SPA 回退入口 /app（/index.html 会被静态资源 307 回 / 形成循环）
    expect(root2.headers.get('location')).toBe('/app');
  });
});
