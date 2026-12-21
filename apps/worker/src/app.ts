/** Hono 应用：/api/v1/*（v3.0 §5.7）。所有业务处理都在同目录的纯函数模块里，这里只做装配。 */
import { Hono, type Context, type Next } from 'hono';
import { z } from 'zod';
import {
  authenticate,
  clearSessionCookie,
  createSession,
  deleteAllCloudData,
  getAccount,
  loginSchema,
  passwordSchema,
  setSessionCookie,
  setupSchema,
  upsertDevice,
  type AuthContext,
  type DeviceRow,
} from './auth.ts';
import {
  completeBackup,
  deleteBackup,
  listBackups,
  putBackupPart,
} from './backups.ts';
import { handleFileGet, handleFilePut } from './files.ts';
import { handleMaintenance } from './maintenance.ts';
import { ensureSchema } from './migrate.ts';
import { handleSetupClaim, handleSetupStatus, verifySetupToken } from './setup.ts';
import { renderSetupPage } from './setup-page.ts';
import { handlePull } from './pull.ts';
import { handlePush } from './push.ts';
import {
  handleDeletePasskey,
  handleListPasskeys,
  handleLoginOptions,
  handleLoginVerify,
  handleRegisterOptions,
  handleRegisterVerify,
} from './passkeys.ts';
import {
  handleCapture,
  handleCreateToken,
  handleListTokens,
  handleRecentNotes,
  handleRevokeToken,
  identifyApi,
  isPatRequest,
} from './tokens.ts';
import { APP_VERSION, LIMITS, MIN_PROTOCOL, PROTOCOL, SESSION_TTL_MS, nowOf, type Env } from './types.ts';
import { errorJson, json, sha256Hex, timingSafeEqualStr } from './util.ts';

type AppEnv = { Bindings: Env; Variables: { auth: AuthContext } };

const TAURI_ORIGINS = new Set(['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']);
const CORS_HEADERS = 'Authorization, Content-Type, X-Content-SHA256, X-Note-Protocol, X-Note-Client';

function isAllowedOrigin(origin: string, requestUrl: string, env: Env): boolean {
  if (TAURI_ORIGINS.has(origin)) return true;
  try {
    if (new URL(origin).origin === new URL(requestUrl).origin) return true;
  } catch {
    return false;
  }
  const extra = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return extra.includes(origin);
}

function sessionResponse(
  channel: 'web' | 'desktop',
  token: string,
  extra: Record<string, unknown>,
): Response {
  if (channel === 'web') {
    return json(extra, 200, { 'set-cookie': setSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)) });
  }
  return json({ ...extra, token });
}

export function createApp() {
  const app = new Hono<AppEnv>();

  // 首次请求自动建表/迁移（Deploy to Cloudflare 一键部署不依赖外部迁移命令）
  app.use('/api/v1/*', async (c, next) => {
    await ensureSchema(c.env.DB);
    await next();
  });

  // 根路径：未初始化时引导到 /setup；已初始化后交回静态应用（/app 走 SPA 回退；/index.html 会被静态资源 307 回 / 造成循环）
  app.get('/', async (c) => {
    await ensureSchema(c.env.DB);
    const account = await getAccount(c.env.DB);
    return new Response(null, {
      status: 302,
      headers: { location: account ? '/app' : '/setup', 'cache-control': 'no-store' },
    });
  });

  app.get('/setup', async (c) => {
    await ensureSchema(c.env.DB);
    return renderSetupPage(c.env, c.req.url);
  });


  // CORS + 预检（Tauri webview 与 Worker 不同源；Web 端同源）
  app.use('/api/v1/*', async (c, next) => {
    const origin = c.req.header('origin');
    const allowed = origin !== undefined && origin !== '' && isAllowedOrigin(origin, c.req.url, c.env);
    const cors = (): Record<string, string> => ({
      'access-control-allow-origin': origin ?? '',
      vary: 'Origin',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'access-control-allow-headers': CORS_HEADERS,
      'access-control-max-age': '86400',
    });
    if (c.req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: allowed ? cors() : {} });
    }
    await next();
    if (allowed) {
      for (const [k, v] of Object.entries(cors())) c.res.headers.set(k, v);
    }
  });

  // 写请求 Origin 校验（v3.0 §5.7）：非 GET 必须来自同源 / Tauri / ALLOWED_ORIGINS，缺失或不符 403
  // 例外：个人 API Token（Authorization: Bearer note_pat_…，ADR-0012）由脚本/快捷指令显式携带，不是会被浏览器自动附带的 Cookie 会话
  app.use('/api/v1/*', async (c, next) => {
    if (c.req.method === 'GET' || c.req.method === 'HEAD' || c.req.method === 'OPTIONS') return next();
    if (isPatRequest(c.req.raw)) return next();
    const origin = c.req.header('origin');
    if (!origin || !isAllowedOrigin(origin, c.req.url, c.env)) {
      return json({ error: 'forbidden_origin', message: '请求来源不受信任' }, 403);
    }
    await next();
  });

  // 协议版本：除 health 外都要求 X-Note-Protocol: 1；过旧返回 426
  app.use('/api/v1/*', async (c, next) => {
    if (c.req.path === '/api/v1/health') return next();
    const proto = c.req.header('x-note-protocol');
    if (proto === undefined || proto === '' || proto !== String(PROTOCOL)) {
      return json(
        { error: 'protocol_unsupported', message: '客户端协议版本过旧或缺失，请升级 note 后再试。', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL },
        426,
      );
    }
    await next();
  });

  const requireAuth = async (c: Context<AppEnv>, next: Next) => {
    const auth = await authenticate(c.env, c.req.raw);
    if (!auth) return errorJson(401, 'unauthorized', '未登录或会话已失效，请重新登录');
    c.set('auth', auth);
    await next();
  };

  // 一键部署后的自设置（部署后 60 分钟内一次；已配置 SETUP_TOKEN 时只接受机密）
  app.get('/api/v1/setup/status', async (c) => handleSetupStatus(c.env));

  app.post('/api/v1/setup/claim', async (c) => handleSetupClaim(c.env, new URL(c.req.url).origin));

  app.get('/api/v1/health', async (c) => {
    const account = await getAccount(c.env.DB);
    return json({ name: 'note', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL, needsSetup: account === null, version: APP_VERSION });
  });

  app.get('/api/v1/auth/params', async (c) => {
    const account = await getAccount(c.env.DB);
    if (!account) return json({ needsSetup: true, salt: null, kdf: null, email: null });
    return json({ needsSetup: false, salt: account.auth_salt, kdf: JSON.parse(account.auth_kdf) as unknown, email: account.email });
  });

  app.post('/api/v1/auth/setup', async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = setupSchema.safeParse(body);
    if (!parsed.success) return errorJson(400, 'bad_request', `初始化信息不完整：${parsed.error.issues[0]?.message ?? ''}`);
    const input = parsed.data;
    const existing = await getAccount(c.env.DB);
    if (existing) return errorJson(409, 'already_setup', '这个实例已经初始化过了。忘记密码请运行 recovery:owner。');
    if (!(await verifySetupToken(c.env, input.setupToken))) {
      return errorJson(403, 'bad_setup_token', 'SETUP_TOKEN 不正确（或部署已超过 60 分钟，自动设置入口已关闭）');
    }
    const now = nowOf(c.env);
    const hash = await sha256Hex(input.authKey);
    await c.env.DB.prepare(
      'INSERT INTO account (id, email, auth_salt, auth_kdf, auth_key_hash, created_at) VALUES (1, ?, ?, ?, ?, ?)',
    )
      .bind(input.email.toLowerCase(), input.salt, input.kdf, hash, now)
      .run();
    await upsertDevice(c.env.DB, input.device, now);
    const session = await createSession(c.env.DB, input.device.id, now);
    return sessionResponse(input.channel, session.token, { ok: true, deviceId: input.device.id, expiresAt: session.expiresAt });
  });

  app.post('/api/v1/auth/login', async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) return errorJson(400, 'bad_request', '登录信息不完整');
    const input = parsed.data;
    const account = await getAccount(c.env.DB);
    const hash = await sha256Hex(input.authKey);
    const emailOk = account !== null && account.email === input.email.toLowerCase();
    const keyOk = account !== null && timingSafeEqualStr(account.auth_key_hash.toLowerCase(), hash);
    if (!account || !emailOk || !keyOk) return errorJson(401, 'invalid_credentials', '邮箱或密码不正确');
    const now = nowOf(c.env);
    await upsertDevice(c.env.DB, input.device, now);
    const session = await createSession(c.env.DB, input.device.id, now);
    return sessionResponse(input.channel, session.token, { ok: true, deviceId: input.device.id, expiresAt: session.expiresAt });
  });

  app.post('/api/v1/auth/logout', requireAuth, async (c) => {
    const auth = c.get('auth');
    await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?').bind(nowOf(c.env), auth.session.id).run();
    return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() });
  });

  app.get('/api/v1/me', requireAuth, async (c) => {
    const auth = c.get('auth');
    return json({
      email: auth.account.email,
      device: { id: auth.device.id, name: auth.device.name, platform: auth.device.platform },
      session: { expiresAt: auth.session.expires_at },
      limits: { ...LIMITS },
    });
  });

  // Passkey（WebAuthn，M7-04 / ADR-0013）：注册需已登录；登录选项/校验免鉴权但受 Origin 校验约束
  app.post('/api/v1/auth/passkey/register/options', requireAuth, async (c) => {
    return handleRegisterOptions(c.env, c.req.raw, c.get('auth'));
  });

  app.post('/api/v1/auth/passkey/register/verify', requireAuth, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    return handleRegisterVerify(c.env, c.req.raw, body);
  });

  app.post('/api/v1/auth/passkey/login/options', async (c) => handleLoginOptions(c.env, c.req.raw));

  app.post('/api/v1/auth/passkey/login/verify', async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    return handleLoginVerify(c.env, c.req.raw, body);
  });

  app.get('/api/v1/auth/passkeys', requireAuth, async (c) => handleListPasskeys(c.env));

  app.delete('/api/v1/auth/passkeys/:id', requireAuth, async (c) => handleDeletePasskey(c.env, c.req.param('id') ?? ''));

  app.post('/api/v1/sync/push', requireAuth, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const res = await handlePush(c.env, body, c.get('auth').device.id);
    return json(res.body, res.status as 200 | 400 | 403);
  });

  app.get('/api/v1/sync/pull', requireAuth, async (c) => {
    const after = Number(c.req.query('after') ?? '0');
    const limit = Number(c.req.query('limit') ?? String(LIMITS.pull));
    const res = await handlePull(c.env, Number.isFinite(after) ? after : 0, limit);
    return json(res);
  });

  app.put('/api/v1/files/:attachmentId', requireAuth, async (c) => {
    return handleFilePut(c.env, c.req.param('attachmentId') ?? '', c.req.query('kind') ?? 'orig', c.req.raw);
  });

  app.get('/api/v1/files/:attachmentId', requireAuth, async (c) => {
    return handleFileGet(c.env, c.req.param('attachmentId') ?? '', c.req.query('kind') ?? 'orig', c.req.raw);
  });

  app.get('/api/v1/devices', requireAuth, async (c) => {
    const rows = await c.env.DB.prepare(
      'SELECT id, name, platform, last_seen_at, last_cursor, created_at, revoked_at FROM devices ORDER BY created_at ASC',
    ).all<DeviceRow>();
    return json({ devices: rows.results });
  });

  app.delete('/api/v1/devices/:id', requireAuth, async (c) => {
    const auth = c.get('auth');
    const id = c.req.param('id') ?? '';
    const now = nowOf(c.env);
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE devices SET revoked_at = ? WHERE id = ?').bind(now, id),
      c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE device_id = ? AND revoked_at IS NULL').bind(now, id),
    ]);
    const headers: Record<string, string> = id === auth.device.id ? { 'set-cookie': clearSessionCookie() } : {};
    return json({ ok: true }, 200, headers);
  });

  app.post('/api/v1/account/password', requireAuth, async (c) => {
    const auth = c.get('auth');
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = passwordSchema.safeParse(body);
    if (!parsed.success) return errorJson(400, 'bad_request', '密码参数不完整');
    const hash = await sha256Hex(parsed.data.newAuthKey);
    const now = nowOf(c.env);
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE account SET auth_salt = ?, auth_kdf = ?, auth_key_hash = ? WHERE id = 1').bind(
        parsed.data.newSalt,
        parsed.data.newKdf,
        hash,
      ),
      c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE id != ? AND revoked_at IS NULL').bind(now, auth.session.id),
    ]);
    return json({ ok: true });
  });

  app.delete('/api/v1/account', requireAuth, async (c) => {
    const auth = c.get('auth');
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = z.object({ confirm: z.literal('DELETE'), authKey: z.string().min(32).max(256) }).safeParse(body);
    if (!parsed.success) return errorJson(400, 'bad_request', '需要 {"confirm":"DELETE","authKey":"..."}');
    const hash = await sha256Hex(parsed.data.authKey);
    if (!timingSafeEqualStr(auth.account.auth_key_hash.toLowerCase(), hash)) {
      return errorJson(403, 'invalid_credentials', '密码不正确，未删除任何数据');
    }
    await deleteAllCloudData(c.env);
    return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() });
  });

  // 个人 API Token 管理（仅会话鉴权，PAT 不能用于生成/撤销 Token）
  app.get('/api/v1/tokens', requireAuth, async (c) => handleListTokens(c.env));

  app.post('/api/v1/tokens', requireAuth, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    return handleCreateToken(c.env, body);
  });

  app.delete('/api/v1/tokens/:id', requireAuth, async (c) => handleRevokeToken(c.env, c.req.param('id') ?? ''));

  // 开放接口（M7-03 / ADR-0012）：会话或个人 API Token 均可
  app.post('/api/v1/capture', async (c) => {
    const identity = await identifyApi(c.env, c.req.raw);
    if (!identity) return errorJson(401, 'unauthorized', 'Token 无效或已撤销，请重新生成');
    return handleCapture(c.env, c.req.raw, identity);
  });

  app.get('/api/v1/notes/recent', async (c) => {
    const identity = await identifyApi(c.env, c.req.raw);
    if (!identity) return errorJson(401, 'unauthorized', 'Token 无效或已撤销，请重新生成');
    return handleRecentNotes(c.env, c.req.query('limit'));
  });

  app.post('/api/v1/maintenance/run', requireAuth, async (c) => {
    return json(await handleMaintenance(c.env));
  });

  app.put('/api/v1/backups/:date/parts/:n', requireAuth, async (c) => {
    return putBackupPart(c.env, c.req.param('date') ?? '', c.req.param('n') ?? '', c.req.raw);
  });

  app.post('/api/v1/backups/:date/complete', requireAuth, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    return completeBackup(c.env, c.req.param('date') ?? '', body);
  });

  app.get('/api/v1/backups', requireAuth, async (c) => listBackups(c.env));

  app.delete('/api/v1/backups/:date', requireAuth, async (c) => deleteBackup(c.env, c.req.param('date') ?? ''));

  app.notFound(() => errorJson(404, 'not_found', '没有这个接口'));

  app.onError((err) => {
    console.error('worker_error', err);
    return errorJson(500, 'internal_error', '服务端出了点问题，请稍后再试；若持续出现，请在设置里复制诊断信息。');
  });

  return app;
}

export const app = createApp();
