/** 测试用内存 R2：支持 sha256 校验、prefix 列举与游标分页 */
import { sha256Hex } from '../util.ts';
import type { R2BucketLike, R2ObjectBodyLike } from '../types.ts';

interface Stored {
  bytes: Uint8Array;
  contentType?: string;
}

export class FakeR2 implements R2BucketLike {
  readonly map = new Map<string, Stored>();

  async put(
    key: string,
    value: ArrayBuffer | Uint8Array | string,
    options?: { httpMetadata?: { contentType?: string }; sha256?: string },
  ): Promise<unknown> {
    const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value instanceof Uint8Array ? value : new Uint8Array(value);
    if (options?.sha256) {
      const actual = await sha256Hex(bytes);
      if (actual !== options.sha256.toLowerCase()) throw new Error('R2 put sha256 mismatch');
    }
    this.map.set(key, { bytes, ...(options?.httpMetadata?.contentType ? { contentType: options.httpMetadata.contentType } : {}) });
    return { key };
  }

  async get(key: string): Promise<R2ObjectBodyLike | null> {
    const entry = this.map.get(key);
    if (!entry) return null;
    return {
      arrayBuffer: async () => entry.bytes.buffer.slice(entry.bytes.byteOffset, entry.bytes.byteOffset + entry.bytes.byteLength) as ArrayBuffer,
      size: entry.bytes.length,
      ...(entry.contentType ? { httpMetadata: { contentType: entry.contentType } } : {}),
    };
  }

  async delete(keys: string | string[]): Promise<void> {
    for (const k of Array.isArray(keys) ? keys : [keys]) this.map.delete(k);
  }

  async list(options?: { prefix?: string; limit?: number; cursor?: string }): Promise<{ objects: Array<{ key: string; size?: number }>; truncated?: boolean; cursor?: string }> {
    const prefix = options?.prefix ?? '';
    const all = [...this.map.keys()].filter((k) => k.startsWith(prefix)).sort();
    const start = options?.cursor ? Number(options.cursor) : 0;
    const limit = options?.limit ?? 1000;
    const page = all.slice(start, start + limit);
    const truncated = start + limit < all.length;
    return {
      objects: page.map((key) => ({ key, size: this.map.get(key)?.bytes.length })),
      truncated,
      ...(truncated ? { cursor: String(start + limit) } : {}),
    };
  }
}
