/**
 * 个人 API Token 与开放接口（M7-03 / ADR-0012）：
 * - Token 管理（仅会话鉴权）：GET/POST /api/v1/tokens、DELETE /api/v1/tokens/:id；只存 SHA-256(token)，明文只返回一次
 * - 开放接口（会话或 `Authorization: Bearer note_pat_…` 均可）：POST /api/v1/capture（单条纯文本卡片，幂等 + 每 Token 每分钟限流）、
 *   GET /api/v1/notes/recent（只读最近 N 条未删除卡片）
 * 计算只做最小插入与一条索引查询，不引入服务端 FTS / 派生数据。
 */
import { clampCreatedAt, uuidv7 } from '@note/core';
import { z } from 'zod';
import { authenticate, type AuthContext } from './auth.ts';
import { changePayload, idsOf, type NoteSnapshot } from './notes.ts';
import {
  CAPTURE_PER_MIN,
  MAX_API_TOKENS,
  RECENT_DEFAULT,
  RECENT_MAX,
  nowOf,
  type D1PreparedStatement,
  type Env,
} from './types.ts';
import { errorJson, json, randomToken, sha256Hex } from './util.ts';

export const PAT_PREFIX = 'note_pat_';
const RATE_WINDOW_MS = 60_000;
const MAX_CONTENT_CHARS = 10_000;

export interface ApiTokenRow {
  id: string;
  name: string;
  token_hash: string;
  created_at: number;
  last_used_at: number | null;
  revoked_at: number | null;
  rl_window_start: number;
  rl_count: number;
}

export interface ApiTokenInfo {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
}

export type ApiIdentity = { kind: 'session'; auth: AuthContext } | { kind: 'token'; token: ApiTokenRow };

function bearerOf(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (!header || !/^Bearer\s+/i.test(header)) return null;
  const value = header.replace(/^Bearer\s+/i, '').trim();
  return value.length > 0 ? value : null;
}

/** 个人 API Token 请求：外部脚本/快捷指令不带 Origin，写请求的 Origin 校验对它单独放行（不是 Cookie 会话） */
export function isPatRequest(request: Request): boolean {
  const bearer = bearerOf(request);
  return bearer !== null && bearer.startsWith(PAT_PREFIX);
}

export async function authenticatePat(env: Env, token: string): Promise<ApiTokenRow | null> {
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare('SELECT * FROM api_tokens WHERE token_hash = ?').bind(hash).first<ApiTokenRow>();
  if (!row || row.revoked_at !== null) return null;
  return row;
}

/** 开放接口的身份：`Bearer note_pat_…` 走个人 Token（只查 api_tokens），其余走会话（Cookie / 桌面端 Bearer） */
export async function identifyApi(env: Env, request: Request): Promise<ApiIdentity | null> {
  const bearer = bearerOf(request);
  if (bearer && bearer.startsWith(PAT_PREFIX)) {
    const token = await authenticatePat(env, bearer);
    return token ? { kind: 'token', token } : null;
  }
  const auth = await authenticate(env, request);
  return auth ? { kind: 'session', auth } : null;
}

function infoOf(row: Pick<ApiTokenRow, 'id' | 'name' | 'created_at' | 'last_used_at' | 'revoked_at'>): ApiTokenInfo {
  return { id: row.id, name: row.name, createdAt: row.created_at, lastUsedAt: row.last_used_at, revokedAt: row.revoked_at };
}

export async function handleListTokens(env: Env): Promise<Response> {
  const rows = await env.DB.prepare(
    'SELECT id, name, created_at, last_used_at, revoked_at FROM api_tokens ORDER BY created_at DESC',
  ).all<Pick<ApiTokenRow, 'id' | 'name' | 'created_at' | 'last_used_at' | 'revoked_at'>>();
  return json({ tokens: rows.results.map(infoOf) });
}

const tokenNameSchema = z.object({ name: z.string().trim().min(1).max(40) });

export async function handleCreateToken(env: Env, body: unknown): Promise<Response> {
  const parsed = tokenNameSchema.safeParse(body);
  if (!parsed.success) return errorJson(400, 'bad_request', '请填写 Token 名称（不超过 40 个字）');
  const active = await env.DB.prepare('SELECT COUNT(*) AS n FROM api_tokens WHERE revoked_at IS NULL').first<{ n: number }>();
  if ((active?.n ?? 0) >= MAX_API_TOKENS) {
    return errorJson(409, 'too_many_tokens', `最多同时保留 ${MAX_API_TOKENS} 个可用 Token，请先撤销不用的。`);
  }
  const now = nowOf(env);
  const id = uuidv7(now);
  const token = `${PAT_PREFIX}${randomToken(32)}`;
  const hash = await sha256Hex(token);
  await env.DB.prepare('INSERT INTO api_tokens (id, name, token_hash, created_at) VALUES (?, ?, ?, ?)')
    .bind(id, parsed.data.name, hash, now)
    .run();
  return json({ ok: true, token, info: { id, name: parsed.data.name, createdAt: now, lastUsedAt: null, revokedAt: null } }, 201);
}

export async function handleRevokeToken(env: Env, id: string): Promise<Response> {
  const now = nowOf(env);
  const res = await env.DB.prepare('UPDATE api_tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').bind(now, id).run();
  if (res.meta.changes === 0) {
    const exists = await env.DB.prepare('SELECT id FROM api_tokens WHERE id = ?').bind(id).first();
    if (!exists) return errorJson(404, 'not_found', '没有这个 Token');
  }
  return json({ ok: true });
}

const captureSchema = z.object({
  text: z.string().trim().min(1).max(MAX_CONTENT_CHARS),
  idempotencyKey: z.string().min(1).max(128).optional(),
  createdAt: z.number().int().positive().optional(),
});

async function readCaptureReceipt(env: Env, mutationKey: string): Promise<Response | null> {
  const prev = await env.DB.prepare('SELECT response_json FROM mutation_results WHERE mutation_id = ?')
    .bind(mutationKey)
    .first<{ response_json: string }>();
  if (!prev) return null;
  const saved = JSON.parse(prev.response_json) as { note: NoteSnapshot };
  return json({ ok: true, duplicate: true, note: saved.note }, 200);
}

export async function handleCapture(env: Env, request: Request, identity: ApiIdentity): Promise<Response> {
  const raw: unknown = await request.json().catch(() => null);
  const parsed = captureSchema.safeParse(raw);
  if (!parsed.success) {
    return errorJson(400, 'bad_request', `内容不完整：${parsed.error.issues[0]?.message ?? ''}`);
  }
  const { text, idempotencyKey, createdAt } = parsed.data;
  const now = nowOf(env);
  const db = env.DB;
  const token = identity.kind === 'token' ? identity.token : null;

  // 限流（个人 Token）：固定 60 秒窗口，状态在下面同一个 batch 里更新，不额外增加查询轮次
  let nextWindowStart = 0;
  let nextCount = 0;
  if (token) {
    let windowStart = token.rl_window_start;
    let count = token.rl_count;
    if (windowStart > now || now - windowStart >= RATE_WINDOW_MS) {
      windowStart = now;
      count = 0;
    }
    if (count >= CAPTURE_PER_MIN) {
      const retryAfter = Math.max(1, Math.ceil((windowStart + RATE_WINDOW_MS - now) / 1000));
      return json({ error: 'rate_limited', message: '发送太快了，请稍后再试。', retryAfter }, 429, {
        'retry-after': String(retryAfter),
      });
    }
    nextWindowStart = windowStart;
    nextCount = count + 1;
  }

  const mutationKey = idempotencyKey ? `capture:${idempotencyKey}` : null;
  if (mutationKey) {
    const receipt = await readCaptureReceipt(env, mutationKey);
    if (receipt) return receipt;
  }

  const noteId = uuidv7(now);
  const effectiveCreatedAt = createdAt !== undefined ? clampCreatedAt(createdAt, now) : now;
  const snapshot: NoteSnapshot = {
    id: noteId,
    content: text,
    createdAt: effectiveCreatedAt,
    clientCreatedAt: effectiveCreatedAt,
    updatedAt: now,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    unlockAt: null,
    rev: 1,
  };
  const deviceId = identity.kind === 'token' ? `api:${identity.token.id}` : `dev:${identity.auth.device.id}`;

  const st: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO note_revisions (note_id, rev, content, pinned, deleted_at, attachments_json, updated_at, device_id, unlock_at)
         VALUES (?, 1, ?, 0, NULL, '[]', ?, ?, NULL)`,
      )
      .bind(noteId, text, now, deviceId),
    db
      .prepare(
        `INSERT INTO notes (id, content, created_at, client_created_at, updated_at, pinned, deleted_at, conflict_of, attachments_json, rev, last_device_id, unlock_at)
         VALUES (?, ?, ?, ?, ?, 0, NULL, NULL, '[]', 1, ?, NULL)`,
      )
      .bind(noteId, text, effectiveCreatedAt, effectiveCreatedAt, now, deviceId),
    db
      .prepare(`INSERT INTO changes (entity_type, entity_id, op, rev, payload, created_at) VALUES ('note', ?, 'upsert', 1, ?, ?)`)
      .bind(noteId, changePayload(snapshot), now),
  ];
  let tokenUpdateIndex: number | null = null;
  if (token) {
    tokenUpdateIndex = st.length;
    st.push(
      db
        .prepare('UPDATE api_tokens SET last_used_at = ?, rl_window_start = ?, rl_count = ? WHERE id = ? AND revoked_at IS NULL')
        .bind(now, nextWindowStart, nextCount, token.id),
    );
  }
  if (mutationKey) {
    st.push(
      db
        .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
        .bind(mutationKey, JSON.stringify({ note: snapshot }), now),
    );
  }

  try {
    const res = await db.batch(st);
    if (tokenUpdateIndex !== null && res[tokenUpdateIndex]?.meta.changes !== 1) {
      return errorJson(401, 'unauthorized', 'Token 已失效，请重新生成');
    }
  } catch (err) {
    // 并发重试同一 idempotencyKey：主键冲突后返回已保存的回执；其余错误交给统一错误处理
    if (mutationKey) {
      const receipt = await readCaptureReceipt(env, mutationKey);
      if (receipt) return receipt;
    }
    throw err;
  }
  return json({ ok: true, note: snapshot }, 201);
}

interface RecentRow {
  id: string;
  content: string;
  created_at: number;
  updated_at: number;
  pinned: number;
  attachments_json: string;
  rev: number;
}

export async function handleRecentNotes(env: Env, limitRaw: string | undefined): Promise<Response> {
  const requested = Number(limitRaw ?? String(RECENT_DEFAULT));
  const limit = Math.max(1, Math.min(RECENT_MAX, Number.isFinite(requested) ? Math.floor(requested) : RECENT_DEFAULT));
  // 封存中的时间胶囊不通过只读接口泄露（M8-02 / ADR-0016）
  const now = nowOf(env);
  const rows = await env.DB.prepare(
    `SELECT id, content, created_at, updated_at, pinned, attachments_json, rev
     FROM notes WHERE deleted_at IS NULL AND (unlock_at IS NULL OR unlock_at <= ?)
     ORDER BY created_at DESC, id DESC LIMIT ?`,
  )
    .bind(now, limit)
    .all<RecentRow>();
  return json({
    notes: rows.results.map((r) => ({
      id: r.id,
      content: r.content,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      pinned: r.pinned === 1,
      attachmentIds: idsOf(r.attachments_json),
      rev: r.rev,
    })),
    limit,
  });
}