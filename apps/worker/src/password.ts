/**
 * 服务端密码哈希（M39-01 / ADR-0025）：WebCrypto PBKDF2-SHA256（10 万次），随机 16 字节盐。
 * 存储格式：`pbkdf2-sha256$<iterations>$<base64url salt>$<base64url hash>`（存在 account.auth_key_hash 列）。
 * 旧版客户端派生 authKey 的 64 位十六进制哈希不再签发新会话；清空后经 recovery:owner /setup 重设。
 */
import { base64UrlDecode, base64UrlEncode, bytesEqual } from './util.ts';

export const PBKDF2_ALG = 'pbkdf2-sha256';
export const PBKDF2_ITERATIONS = 100_000;
const KEY_LENGTH_BITS = 256;

export interface PasswordHashResult {
  hash: string;
  salt: string;
  kdf: string;
}

function normalizePassword(password: string): Uint8Array {
  return new TextEncoder().encode(password.normalize('NFKC'));
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', normalizePassword(password) as unknown as ArrayBuffer, 'PBKDF2', false, ['deriveBits']);
  const saltBuf = salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer;
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBuf, iterations, hash: 'SHA-256' },
    key,
    KEY_LENGTH_BITS,
  );
  return new Uint8Array(bits as ArrayBuffer);
}

export async function hashPassword(password: string): Promise<PasswordHashResult> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  const saltB64 = base64UrlEncode(salt);
  const hashB64 = base64UrlEncode(hash);
  return {
    hash: `${PBKDF2_ALG}$${PBKDF2_ITERATIONS}$${saltB64}$${hashB64}`,
    salt: saltB64,
    kdf: JSON.stringify({ alg: PBKDF2_ALG, iterations: PBKDF2_ITERATIONS }),
  };
}

export function isPasswordHash(stored: string): boolean {
  return /^pbkdf2-sha256\$[0-9]+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/.test(stored);
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!isPasswordHash(stored)) return false;
  const [, iterStr, saltB64, hashB64] = stored.split('$');
  const iterations = Number(iterStr);
  if (!Number.isInteger(iterations) || iterations < 1000 || iterations > 1_000_000) return false;
  const salt = base64UrlDecode(saltB64 ?? '');
  const expected = base64UrlDecode(hashB64 ?? '');
  if (!salt || !expected) return false;
  const actual = await derive(password, salt, iterations);
  return bytesEqual(actual, expected);
}