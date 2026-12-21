/** 客户端生成的每周逻辑备份（v3.0 §7）：Worker 只做鉴权 + 转存 R2，几乎不耗 CPU */
import { z } from 'zod';
import { nowOf, type Env, type R2BucketLike } from './types.ts';
import { storeOf } from './storage.ts';
import { isSha256Hex, json } from './util.ts';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PART_BYTES = 4 * 1024 * 1024;
const KEEP_BACKUPS = 12;

export const manifestSchema = z.object({
  parts: z
    .array(
      z.object({
        n: z.number().int().positive().max(10000),
        sha256: z.string().regex(/^[0-9a-f]{64}$/i),
        bytes: z.number().int().positive().max(MAX_PART_BYTES),
      }),
    )
    .min(1)
    .max(2000),
  counts: z.record(z.string(), z.number().int().nonnegative()),
});

export function isValidDate(date: string): boolean {
  if (!DATE_RE.test(date)) return false;
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

async function listAllKeys(files: R2BucketLike, prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let cursor: string | undefined;
  for (let guard = 0; guard < 1000; guard += 1) {
    const page = await files.list({ prefix, limit: 500, ...(cursor ? { cursor } : {}) });
    for (const o of page.objects) keys.push(o.key);
    if (!page.truncated || !page.cursor) break;
    cursor = page.cursor;
  }
  return keys;
}

function datesOf(keys: string[]): string[] {
  const set = new Set<string>();
  for (const k of keys) {
    const m = /^backups\/(\d{4}-\d{2}-\d{2})\//.exec(k);
    if (m && m[1]) set.add(m[1]);
  }
  return [...set].sort().reverse();
}

export async function putBackupPart(env: Env, date: string, nRaw: string, request: Request): Promise<Response> {
  if (!isValidDate(date)) return json({ error: 'bad_request', message: '日期必须是 YYYY-MM-DD' }, 400);
  const n = Number(nRaw);
  if (!Number.isInteger(n) || n < 1 || n > 10000) return json({ error: 'bad_request', message: '分片号必须是 1–10000 的整数' }, 400);
  const sha = (request.headers.get('x-content-sha256') ?? '').toLowerCase();
  if (!isSha256Hex(sha)) return json({ error: 'bad_request', message: '缺少或非法的 X-Content-SHA256' }, 400);
  const len = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(len) && len > MAX_PART_BYTES) return json({ error: 'payload_too_large', message: '单片备份不能超过 4MB' }, 413);
  const buf = new Uint8Array(await request.arrayBuffer());
  if (buf.length === 0) return json({ error: 'bad_request', message: '空分片' }, 400);
  if (buf.length > MAX_PART_BYTES) return json({ error: 'payload_too_large', message: '单片备份不能超过 4MB' }, 413);
  const key = `backups/${date}/parts/${n}.gz`;
  await storeOf(env).put(key, buf, { httpMetadata: { contentType: 'application/gzip' }, sha256: sha });
  return json({ ok: true, date, part: n, bytes: buf.length, sha256: sha });
}

export async function completeBackup(env: Env, date: string, body: unknown): Promise<Response> {
  if (!isValidDate(date)) return json({ error: 'bad_request', message: '日期必须是 YYYY-MM-DD' }, 400);
  const parsed = manifestSchema.safeParse(body);
  if (!parsed.success) {
    return json({ error: 'bad_request', message: `manifest 不合法：${parsed.error.issues[0]?.message ?? ''}` }, 400);
  }
  const { parts, counts } = parsed.data;
  const files = storeOf(env);
  const keys = new Set(await listAllKeys(files, `backups/${date}/parts/`));
  // 只允许一份完整、恰好匹配分片清单的备份：多余的旧分片会让恢复歧义
  const expected = new Set(parts.map((p) => `backups/${date}/parts/${p.n}.gz`));
  if (keys.size !== expected.size || [...expected].some((k) => !keys.has(k))) {
    return json({ error: 'incomplete', message: '分片与 manifest 不一致；请重新上传或换个日期' }, 409);
  }
  const manifest = { version: 1, date, parts, counts, completedAt: nowOf(env) };
  await files.put(`backups/${date}/manifest.json`, JSON.stringify(manifest), {
    httpMetadata: { contentType: 'application/json' },
  });
  // 只保留最近 12 份（按日期倒序）
  const allDates = datesOf(await listAllKeys(files, 'backups/'));
  const toDelete = allDates.slice(KEEP_BACKUPS);
  for (const d of toDelete) {
    const old = await listAllKeys(files, `backups/${d}/`);
    if (old.length > 0) await files.delete(old);
  }
  return json({ ok: true, date, parts: parts.length, kept: allDates.slice(0, KEEP_BACKUPS), deleted: toDelete });
}

export async function listBackups(env: Env): Promise<Response> {
  const keys = await listAllKeys(storeOf(env), 'backups/');
  const backups = datesOf(keys).map((date) => ({
    date,
    parts: keys.filter((k) => k.startsWith(`backups/${date}/parts/`)).length,
    hasManifest: keys.includes(`backups/${date}/manifest.json`),
  }));
  return json({ backups });
}

export async function deleteBackup(env: Env, date: string): Promise<Response> {
  if (!isValidDate(date)) return json({ error: 'bad_request', message: '日期必须是 YYYY-MM-DD' }, 400);
  const files = storeOf(env);
  const keys = await listAllKeys(files, `backups/${date}/`);
  if (keys.length > 0) await files.delete(keys);
  return json({ ok: true, date, deleted: keys.length });
}
