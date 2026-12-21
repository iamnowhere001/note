/** 附件上传 / 下载（v3.0 §5.9）：Worker 不重算大文件哈希，交由 R2 PUT 的 sha256 校验；魔数 + 大小 + MIME 白名单 */
import { isUuid } from '@note/core';
import { nowOf, type Env } from './types.ts';
import { storeOf } from './storage.ts';
import { isSha256Hex, json } from './util.ts';

export const MAX_ORIG_BYTES = 10 * 1024 * 1024;
export const MAX_THUMB_BYTES = 1024 * 1024;
export const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

interface AttachmentRow {
  id: string;
  note_id: string | null;
  mime: string;
  bytes: number;
  sha256: string;
  thumb_sha256: string | null;
  created_at: number;
  detached_at: number | null;
}

export function r2Key(attachmentId: string, kind: 'orig' | 'thumb'): string {
  return kind === 'orig' ? `a/${attachmentId}/orig` : `a/${attachmentId}/thumb.webp`;
}

/** 魔数嗅探：返回实际 MIME；不认识返回 null（SVG 等文本格式直接拒绝） */
export function sniffMime(bytes: Uint8Array): string | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a)
    return 'image/png';
  if (b.length >= 6) {
    const sig = String.fromCharCode(...b.slice(0, 6));
    if (sig === 'GIF87a' || sig === 'GIF89a') return 'image/gif';
  }
  if (b.length >= 12) {
    const riff = String.fromCharCode(...b.slice(0, 4));
    const webp = String.fromCharCode(...b.slice(8, 12));
    if (riff === 'RIFF' && webp === 'WEBP') return 'image/webp';
  }
  return null;
}

export async function handleFilePut(env: Env, attachmentId: string, kind: string, request: Request): Promise<Response> {
  if (!isUuid(attachmentId)) return json({ error: 'bad_request', message: 'attachmentId 必须是 UUID' }, 400);
  if (kind !== 'orig' && kind !== 'thumb') return json({ error: 'bad_request', message: 'kind 只能是 orig 或 thumb' }, 400);
  const declaredSha = (request.headers.get('x-content-sha256') ?? '').toLowerCase();
  if (!isSha256Hex(declaredSha)) return json({ error: 'bad_request', message: '缺少或非法的 X-Content-SHA256' }, 400);
  const mime = (request.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (!(ALLOWED_MIME as readonly string[]).includes(mime)) {
    return json({ error: 'unsupported_media_type', message: '只支持 JPEG / PNG / WebP / GIF（不接受 SVG）' }, 415);
  }
  const maxBytes = kind === 'thumb' ? MAX_THUMB_BYTES : MAX_ORIG_BYTES;
  const lengthHeader = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(lengthHeader) && lengthHeader > maxBytes) {
    return json({ error: 'payload_too_large', message: `文件超过 ${Math.round(maxBytes / 1024 / 1024)}MB 上限` }, 413);
  }
  const buf = new Uint8Array(await request.arrayBuffer());
  if (buf.length === 0 || buf.length > maxBytes) {
    return json({ error: 'payload_too_large', message: buf.length === 0 ? '空文件' : `文件超过 ${Math.round(maxBytes / 1024 / 1024)}MB 上限` }, buf.length === 0 ? 400 : 413);
  }
  const sniffed = sniffMime(buf);
  if (sniffed === null) return json({ error: 'invalid_image', message: '文件内容不是受支持的图片（按文件头判断）' }, 400);
  if (kind === 'orig' && sniffed !== mime) return json({ error: 'mime_mismatch', message: `声明 ${mime} 与文件头 ${sniffed} 不一致` }, 400);
  if (kind === 'thumb' && sniffed !== 'image/webp' && sniffed !== mime) {
    return json({ error: 'mime_mismatch', message: `缩略图声明 ${mime} 与文件头 ${sniffed} 不一致` }, 400);
  }

  const now = nowOf(env);
  const db = env.DB;
  const existing = await db.prepare('SELECT * FROM attachments WHERE id = ?').bind(attachmentId).first<AttachmentRow>();

  if (kind === 'orig') {
    if (existing) {
      if (existing.sha256 === declaredSha) return new Response(null, { status: 204 });
      return json({ error: 'conflict', message: '同一附件 ID 已存在不同内容' }, 409);
    }
    // 先转存 R2（sha256 校验失败会抛错，不落 D1 行）
    await storeOf(env).put(r2Key(attachmentId, 'orig'), buf, { httpMetadata: { contentType: mime }, sha256: declaredSha });
    try {
      await db
        .prepare('INSERT INTO attachments (id, note_id, mime, bytes, sha256, created_at) VALUES (?, NULL, ?, ?, ?, ?)')
        .bind(attachmentId, mime, buf.length, declaredSha, now)
        .run();
    } catch (err) {
      // 并发上传同 ID：若已存在同哈希视为成功
      const again = await db.prepare('SELECT * FROM attachments WHERE id = ?').bind(attachmentId).first<AttachmentRow>();
      if (again && again.sha256 === declaredSha) return new Response(null, { status: 204 });
      throw err;
    }
    return json({ ok: true, id: attachmentId, kind: 'orig', sha256: declaredSha, bytes: buf.length });
  }

  // thumb
  if (!existing) return json({ error: 'not_found', message: '请先上传原图（kind=orig）' }, 404);
  if (existing.thumb_sha256 === declaredSha) return new Response(null, { status: 204 });
  if (existing.thumb_sha256 !== null) return json({ error: 'conflict', message: '该附件的缩略图已存在不同内容' }, 409);
  await storeOf(env).put(r2Key(attachmentId, 'thumb'), buf, { httpMetadata: { contentType: mime }, sha256: declaredSha });
  await db
    .prepare('UPDATE attachments SET thumb_sha256 = ? WHERE id = ? AND thumb_sha256 IS NULL')
    .bind(declaredSha, attachmentId)
    .run();
  return json({ ok: true, id: attachmentId, kind: 'thumb', sha256: declaredSha, bytes: buf.length });
}

export async function handleFileGet(env: Env, attachmentId: string, kind: string, request: Request): Promise<Response> {
  if (!isUuid(attachmentId)) return json({ error: 'bad_request', message: 'attachmentId 必须是 UUID' }, 400);
  if (kind !== 'orig' && kind !== 'thumb') return json({ error: 'bad_request', message: 'kind 只能是 orig 或 thumb' }, 400);
  const row = await env.DB.prepare('SELECT * FROM attachments WHERE id = ?').bind(attachmentId).first<AttachmentRow>();
  if (!row) return json({ error: 'not_found', message: '附件不存在' }, 404);
  const sha = kind === 'orig' ? row.sha256 : row.thumb_sha256;
  if (!sha) return json({ error: 'not_found', message: '缩略图尚未生成' }, 404);
  const etag = `"${sha}"`;
  if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
  const obj = await storeOf(env).get(r2Key(attachmentId, kind));
  if (!obj) return json({ error: 'not_found', message: '对象存储中不存在该文件' }, 404);
  const body = await obj.arrayBuffer();
  const type = kind === 'orig' ? row.mime : (obj.httpMetadata?.contentType ?? 'image/webp');
  return new Response(body, {
    status: 200,
    headers: {
      'content-type': type,
      'content-length': String(body.byteLength),
      ETag: etag,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-SHA256': sha,
    },
  });
}
