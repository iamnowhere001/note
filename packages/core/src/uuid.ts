import { z } from 'zod';

/** UUIDv7（RFC 9562）：时间有序、客户端生成 */

export type RandomBytes = (n: number) => Uint8Array;

function defaultRandom(n: number): Uint8Array {
  const bytes = new Uint8Array(n);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

export function uuidv7(now: number = Date.now(), random: RandomBytes = defaultRandom): string {
  const bytes = new Uint8Array(16);
  let ts = Math.max(0, Math.trunc(now));
  for (let i = 5; i >= 0; i -= 1) {
    bytes[i] = ts % 256;
    ts = Math.floor(ts / 256);
  }
  const rnd = random(10);
  for (let i = 0; i < 10; i += 1) bytes[6 + i] = rnd[i] as number;
  bytes[6] = ((bytes[6] as number) & 0x0f) | 0x70; // version 7
  bytes[8] = ((bytes[8] as number) & 0x3f) | 0x80; // variant 10xx
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(s: string): boolean {
  return UUID_RE.test(s);
}

/** 协议层 UUID 校验（与 uuidv7 共用同一正则，避免 schemas ↔ docs 循环依赖） */
export const uuidSchema = z.string().regex(UUID_RE, '需要 UUID');
