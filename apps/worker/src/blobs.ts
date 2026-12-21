/**
 * 无 R2 的对象存储：把附件与备份分块存进 D1（免费层不需要绑定付款方式）。
 * 实现与 R2BucketLike 相同的最小接口，调用方（files/backups/auth）无需区分后端。
 * 单块 900KB：低于 D1 单行/单值 2MB 上限，留下足够余量。
 */
import type { D1Database, R2BucketLike, R2ObjectBodyLike } from './types.ts';
import { sha256Hex } from './util.ts';

export const BLOB_CHUNK_BYTES = 900_000;

const enc = new TextEncoder();

function toBytes(value: ArrayBuffer | Uint8Array | string): Uint8Array {
  if (typeof value === 'string') return enc.encode(value);
  return value instanceof Uint8Array ? value : new Uint8Array(value);
}

function exactBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function escapeLike(prefix: string): string {
  return prefix.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

export class D1BlobStore implements R2BucketLike {
  constructor(private readonly db: D1Database) {}

  async put(
    key: string,
    value: ArrayBuffer | Uint8Array | string,
    options?: { httpMetadata?: { contentType?: string }; sha256?: string },
  ): Promise<unknown> {
    const bytes = toBytes(value);
    if (options?.sha256) {
      const actual = await sha256Hex(bytes);
      if (actual !== options.sha256.toLowerCase()) throw new Error('D1 blob put sha256 mismatch');
    }
    const stmts = [this.db.prepare('DELETE FROM blobs WHERE key = ?').bind(key)];
    const count = Math.max(1, Math.ceil(bytes.byteLength / BLOB_CHUNK_BYTES));
    for (let i = 0; i < count; i += 1) {
      const part = bytes.slice(i * BLOB_CHUNK_BYTES, Math.min(bytes.byteLength, (i + 1) * BLOB_CHUNK_BYTES));
      stmts.push(this.db.prepare('INSERT INTO blobs (key, chunk, data) VALUES (?, ?, ?)').bind(key, i, exactBuffer(part)));
    }
    await this.db.batch(stmts);
    return { key, size: bytes.byteLength };
  }

  async get(key: string): Promise<R2ObjectBodyLike | null> {
    const rows = await this.db
      .prepare('SELECT data FROM blobs WHERE key = ? ORDER BY chunk ASC')
      .bind(key)
      .all<{ data: ArrayBuffer | Uint8Array | string }>();
    if (rows.results.length === 0) return null;
    const parts = rows.results.map((r) => {
      const d = r.data;
      if (typeof d === 'string') return enc.encode(d);
      return d instanceof Uint8Array ? d : new Uint8Array(d);
    });
    const total = parts.reduce((n, p) => n + p.byteLength, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const p of parts) {
      out.set(p, offset);
      offset += p.byteLength;
    }
    return { arrayBuffer: async () => exactBuffer(out), size: total };
  }

  async delete(keys: string | string[]): Promise<void> {
    const list = Array.isArray(keys) ? keys : [keys];
    for (const k of list) {
      await this.db.prepare('DELETE FROM blobs WHERE key = ?').bind(k).run();
    }
  }

  async list(options?: { prefix?: string; limit?: number; cursor?: string }): Promise<{
    objects: Array<{ key: string; size?: number }>;
    truncated?: boolean;
    cursor?: string;
  }> {
    const prefix = options?.prefix ?? '';
    const pattern = `${escapeLike(prefix)}%`;
    const rows = await this.db
      .prepare(
        "SELECT key, SUM(LENGTH(data)) AS size FROM blobs WHERE key LIKE ? ESCAPE '\\' GROUP BY key ORDER BY key ASC",
      )
      .bind(pattern)
      .all<{ key: string; size: number }>();
    const all = rows.results;
    const start = options?.cursor ? Number(options.cursor) : 0;
    const limit = options?.limit ?? 1000;
    const page = all.slice(start, start + limit);
    const truncated = start + limit < all.length;
    return {
      objects: page.map((r) => ({ key: r.key, size: Number(r.size) })),
      truncated,
      ...(truncated ? { cursor: String(start + limit) } : {}),
    };
  }
}
