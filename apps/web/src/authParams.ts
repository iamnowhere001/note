/** 客户端 KDF 参数校验（v3.0 §5.7）：防止被篡改的参数把浏览器拖死 */
export interface KdfParams {
  alg: string;
  m: number;
  t: number;
  p: number;
}

export const DEFAULT_KDF: KdfParams = { alg: 'argon2id', m: 65536, t: 3, p: 1 };
export const MAX_KDF_MEMORY_KIB = 128 * 1024;
export const MAX_KDF_TIME = 10;
export const MAX_KDF_PARALLELISM = 4;
export const MIN_PASSWORD_LENGTH = 12;
const SALT_BYTES = 16;

/** 解析并校验 KDF 参数；非法返回 null */
export function parseKdf(raw: unknown): KdfParams | null {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const v = obj as Record<string, unknown>;
  if (v.alg !== 'argon2id') return null;
  const m = v.m;
  const t = v.t;
  const p = v.p;
  if (typeof m !== 'number' || !Number.isInteger(m) || m < 8 || m > MAX_KDF_MEMORY_KIB) return null;
  if (typeof t !== 'number' || !Number.isInteger(t) || t < 1 || t > MAX_KDF_TIME) return null;
  if (typeof p !== 'number' || !Number.isInteger(p) || p < 1 || p > MAX_KDF_PARALLELISM) return null;
  return { alg: 'argon2id', m, t, p };
}

/** 校验 Base64 盐恰好解码为 16 字节 */
export function isValidSaltB64(salt: unknown): salt is string {
  if (typeof salt !== 'string' || salt.length === 0) return false;
  try {
    const bin = atob(salt);
    return bin.length === SALT_BYTES;
  } catch {
    return false;
  }
}

export function validateAuthParams(params: { salt: unknown; kdf: unknown }): { salt: string; kdf: KdfParams } | null {
  const kdf = parseKdf(params.kdf);
  if (!kdf || !isValidSaltB64(params.salt)) return null;
  return { salt: params.salt, kdf };
}
