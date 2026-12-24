import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SERVER_MIGRATIONS } from '@note/db';
import { ensureSchema, resetSchemaCacheForTest } from './migrate.ts';
import { OWNER_PASSWORD, makeHarness } from './test/harness.ts';
import { NodeD1 } from './test/node-d1.ts';

const NOW = 1_766_100_000_000;

describe('Worker 自迁移（一键部署不需要外部迁移命令）', () => {
  it('空库首次请求自动建全部表并可完成初始化', async () => {
    const db = new NodeD1(); // 未 migrate：模拟全新 D1
    const h = await makeHarness();
    // 换一个干净 DB / 环境，模拟按钮部署后的首次访问
    Object.assign(h.env, { DB: db, FILES: undefined, SETUP_TOKEN: undefined });
    h.setNow(NOW + 1000);
    resetSchemaCacheForTest(db);
    const health = await h.request('/api/v1/health');
    expect(health.status).toBe(200);
    const body = (await health.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ needsSetup: true, protocol: 3, runtime: 'worker+d1' });
    const migrated = db.db.prepare('SELECT name FROM d1_migrations ORDER BY id').all() as Array<{ name: string }>;
    expect(migrated.map((r) => r.name)).toEqual([
      '0001_init.sql',
      '0002_api_tokens.sql',
      '0003_passkeys.sql',
      '0004_time_capsule.sql',
      '0005_d1_storage_and_setup.sql',
      '0006_sync_v3_and_pairing.sql',
      '0007_db_index_optimization.sql',
      '0008_docs.sql',
      '0009_docs_index_optimization.sql',
    ]);
    // 再请求一次不重复执行（幂等）
    expect((await h.request('/api/v1/health')).status).toBe(200);
    ensureSchema(db);
  });

  it('apps/worker/migrations 文件与 SERVER_MIGRATIONS 逐条一致', async () => {
    const files = [
      '0001_init.sql',
      '0002_api_tokens.sql',
      '0003_passkeys.sql',
      '0004_time_capsule.sql',
      '0005_d1_storage_and_setup.sql',
      '0006_sync_v3_and_pairing.sql',
      '0007_db_index_optimization.sql',
      '0008_docs.sql',
      '0009_docs_index_optimization.sql',
    ];
    for (const [i, file] of files.entries()) {
      const sql = readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8').trim();
      expect(SERVER_MIGRATIONS[i]?.sql.trim()).toBe(sql);
    }
  });

  it('0007 索引优化：查询计划所需索引存在，冗余索引已移除', () => {
    const db = new NodeD1();
    db.migrate();
    const names = new Set(
      (db.db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as Array<{ name: string }>).map((r) => r.name),
    );
    for (const name of [
      'idx_notes_created',
      'idx_attachments_gc',
      'idx_note_revisions_updated',
      'idx_mutation_results_created',
      'idx_sessions_device',
      'idx_sessions_expires',
      'idx_sessions_revoked',
      'idx_pair_tokens_creator',
      'idx_webauthn_challenges_expires',
    ]) {
      expect(names.has(name), `缺少索引 ${name}`).toBe(true);
    }
    for (const name of ['idx_changes_entity', 'idx_changes_created', 'idx_notes_pinned']) {
      expect(names.has(name), `冗余索引仍在 ${name}`).toBe(false);
    }
    const planOf = (sql: string): string =>
      (db.db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all() as Array<{ detail: string }>).map((r) => r.detail).join('\n');
    const recent = planOf('SELECT id FROM notes WHERE deleted_at IS NULL ORDER BY created_at DESC, id DESC LIMIT 20');
    expect(recent).toContain('idx_notes_created');
    expect(recent).not.toContain('TEMP B-TREE');
    const orphan = planOf(
      'SELECT id FROM attachments WHERE note_id IS NULL AND COALESCE(detached_at, created_at) < 100 ORDER BY COALESCE(detached_at, created_at) ASC LIMIT 20',
    );
    expect(orphan).toContain('idx_attachments_gc');
    expect(orphan).not.toContain('TEMP B-TREE');
  });
});

describe('服务端单页初始化（M36-01 / ADR-0024）', () => {
  it('未配置 SETUP_TOKEN：首个访问者直接填邮箱+密码完成初始化，之后永久 409', async () => {
    const h = await makeHarness({ files: false });
    delete h.env.SETUP_TOKEN;
    h.setNow(NOW);
    const before = (await (await h.request('/api/v1/auth/params')).json()) as Record<string, unknown>;
    expect(before).toEqual({ needsSetup: true, email: null });

    const page = await h.app.fetch(new Request('https://note.test/setup'), h.env);
    expect(page.status).toBe(200);
    expect(page.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(page.headers.get('referrer-policy')).toBe('no-referrer');
    const html = await page.text();
    expect(html).toContain('设置这台服务器');
    expect(html).toContain('type="password"');
    expect(html).not.toContain('初始化口令');
    expect(html).not.toContain('http://');

    const body = {
      email: 'Owner@Example.com',
      password: OWNER_PASSWORD,
      device: { id: 'dev-desktop-01', name: 'Mac', platform: 'macos' },
      channel: 'desktop',
    };
    const ok = await h.request('/api/v1/auth/setup', { method: 'POST', body: JSON.stringify(body) });
    expect(ok.status).toBe(200);
    const result = (await ok.json()) as { token: string; deviceId: string };
    // token 已下发，但响应体与库里都不保存任何明文凭据
    expect(result.token.length).toBeGreaterThan(20);
    const row = h.db.db.prepare('SELECT auth_key_hash, auth_salt, auth_kdf FROM account WHERE id = 1').get() as {
      auth_key_hash: string;
      auth_salt: string;
      auth_kdf: string;
    };
    expect(row.auth_key_hash.startsWith('pbkdf2-sha256$100000$')).toBe(true);
    expect(row.auth_key_hash).not.toContain(OWNER_PASSWORD);

    const again = await h.request('/api/v1/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ ...body, password: 'another long passphrase 42' }),
    });
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ error: 'already_setup' });

    const after = (await (await h.request('/api/v1/auth/params')).json()) as Record<string, unknown>;
    expect(after).toEqual({ needsSetup: false, email: 'owner@example.com' });
    const done = await h.app.fetch(new Request('https://note.test/setup'), h.env);
    expect(await done.text()).toContain('已经设置好了');
    const root = await h.app.fetch(new Request('https://note.test/'), h.env);
    expect(root.status).toBe(302);
    expect(root.headers.get('location')).toBe('/app');
  });

  it('配置了 SETUP_TOKEN：必须填写正确口令，且不再有 60 分钟窗口与 setup/claim 接口', async () => {
    const h = await makeHarness({ files: false });
    h.setNow(NOW);
    const page = await h.app.fetch(new Request('https://note.test/setup'), h.env);
    const html = await page.text();
    expect(html).toContain('初始化口令');
    const wrong = await h.request('/api/v1/auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        setupToken: 'wrong-token',
        email: 'owner@example.com',
        password: OWNER_PASSWORD,
        device: { id: 'dev-desktop-01', name: 'Mac', platform: 'macos' },
      }),
    });
    expect(wrong.status).toBe(403);
    expect(await wrong.json()).toMatchObject({ error: 'bad_setup_token' });
    expect((await h.request('/api/v1/setup/claim', { method: 'POST' })).status).toBe(404);
    expect((await h.request('/api/v1/setup/status')).status).toBe(404);
    const ok = await h.request('/api/v1/auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        setupToken: 'setup-secret-token',
        email: 'owner@example.com',
        password: OWNER_PASSWORD,
        device: { id: 'dev-desktop-01', name: 'Mac', platform: 'macos' },
      }),
    });
    expect(ok.status).toBe(200);
    const root = await h.app.fetch(new Request('https://note.test/'), h.env);
    expect(root.headers.get('location')).toBe('/app');
  });

  it('recovery:owner 清空凭据后 /setup 重新可用；旧凭据登录被拒，旧会话全部失效', async () => {
    const h = await makeHarness({ files: false });
    const owner = await h.request('/api/v1/auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        setupToken: 'setup-secret-token',
        email: 'owner@example.com',
        password: OWNER_PASSWORD,
        device: { id: 'dev-desktop-01', name: 'Mac', platform: 'macos' },
        channel: 'desktop',
      }),
    });
    expect(owner.status).toBe(200);
    // 模拟 pnpm recovery:owner：清空凭据 + 吊销全部会话
    h.db.db.prepare("UPDATE account SET auth_key_hash = '', auth_salt = '', auth_kdf = '{}' WHERE id = 1").run();
    h.db.db.prepare('UPDATE sessions SET revoked_at = ? WHERE revoked_at IS NULL').run(h.now);
    const params = (await (await h.request('/api/v1/auth/params')).json()) as Record<string, unknown>;
    expect(params.needsSetup).toBe(true);
    const reset = await h.request('/api/v1/auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        setupToken: 'setup-secret-token',
        email: 'owner@example.com',
        password: 'a brand new passphrase 99',
        device: { id: 'dev-desktop-01', name: 'Mac', platform: 'macos' },
        channel: 'desktop',
      }),
    });
    expect(reset.status).toBe(200);
    const oldLogin = await h.request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'owner@example.com',
        password: OWNER_PASSWORD,
        device: { id: 'dev-desktop-02', name: 'X', platform: 'web' },
      }),
    });
    expect(oldLogin.status).toBe(401);
  });
});