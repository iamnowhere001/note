/** 图片附件格式与尺寸规则（v3.0 §5.9）：客户端上传前校验与缩放计算 */
export const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIME)[number];

export const MAX_INPUT_BYTES = 20 * 1024 * 1024;
export const MAX_ORIG_BYTES = 10 * 1024 * 1024;
export const MAX_THUMB_BYTES = 1024 * 1024;
export const MAX_IMAGE_SIDE = 2560;
export const THUMB_SIDE = 480;
export const MAX_ATTACHMENTS = 9;

export function sniffImageMime(bytes: Uint8Array): AllowedImageMime | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (
    b.length >= 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  ) {
    return 'image/png';
  }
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

export function isAllowedImageMime(mime: string): mime is AllowedImageMime {
  return (ALLOWED_IMAGE_MIME as readonly string[]).includes(mime);
}

export function validateImageBytes(
  bytes: Uint8Array,
  declaredMime: string,
  kind: 'orig' | 'thumb' = 'orig',
): { ok: true; mime: AllowedImageMime } | { ok: false; reason: 'empty' | 'too_large' | 'unsupported' | 'mime_mismatch' } {
  if (bytes.length === 0) return { ok: false, reason: 'empty' };
  const limit = kind === 'thumb' ? MAX_THUMB_BYTES : MAX_ORIG_BYTES;
  if (bytes.length > limit) return { ok: false, reason: 'too_large' };
  const sniffed = sniffImageMime(bytes);
  if (!sniffed) return { ok: false, reason: 'unsupported' };
  const declared = declaredMime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (kind === 'orig' && declared !== sniffed) return { ok: false, reason: 'mime_mismatch' };
  if (kind === 'thumb' && sniffed !== 'image/webp' && declared !== sniffed) return { ok: false, reason: 'mime_mismatch' };
  return { ok: true, mime: sniffed };
}

/** 等比缩放到长边不超过 maxSide（小图不放大） */
export function fitDimensions(width: number, height: number, maxSide: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 1, height: 1 };
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
