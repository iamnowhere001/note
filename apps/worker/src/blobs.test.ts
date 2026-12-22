import { describe, expect, it } from 'vitest';
import { D1BlobStore, BLOB_CHUNK_BYTES } from './blobs.ts';
import { freshDb } from './test/node-d1.ts';
import { sha256Hex } from './util.ts';
import { OWNER_PASSWORD, PNG_BYTES, makeHarness, setupOwner } from './test/harness.ts';

describe('D1 分块对象存储（无 R2、不绑卡）', () => {
  it('跨多个 900KB 分块的写入与读出一致；sha256 不符拒绝写入', async () => {
    const store = new D1BlobStore(freshDb());
    const big = new Uint8Array(BLOB_CHUNK_BYTES * 2 + 17);
    for (let i = 0; i < big.length; i += 1) big[i] = i % 251;
    const sha = await sha256Hex(big);
    await store.put('a/1/orig', big, { sha256: sha });
    const got = await store.get('a/1/orig');
    expect(got).not.toBeNull();
    expect(new Uint8Array(await got!.arrayBuffer())).toEqual(big);
    expect(got!.size).toBe(big.length);
    await expect(store.put('a/2/orig', big, { sha256: 'f'.repeat(64) })).rejects.toThrow(/sha256/);
    expect(await store.get('a/2/orig')).toBeNull();
  });

  it('按前缀列出、分页游标与删除；前缀中的 % 与 _ 不当通配符', async () => {
    const store = new D1BlobStore(freshDb());
    await store.put('backups/2026-12-01/parts/1.gz', 'a');
    await store.put('backups/2026-12-02/parts/1.gz', 'b');
    await store.put('backups/2026-12-02/manifest.json', 'c');
    await store.put('x_y/1', 'd');
    const page1 = await store.list({ prefix: 'backups/', limit: 2 });
    expect(page1.objects.map((o) => o.key)).toEqual(['backups/2026-12-01/parts/1.gz', 'backups/2026-12-02/manifest.json']);
    expect(page1.truncated).toBe(true);
    const page2 = await store.list({ prefix: 'backups/', limit: 2, cursor: page1.cursor });
    expect(page2.objects.map((o) => o.key)).toEqual(['backups/2026-12-02/parts/1.gz']);
    expect(page2.truncated).toBe(false);
    expect((await store.list({ prefix: 'x_' })).objects.map((o) => o.key)).toEqual(['x_y/1']);
    expect((await store.list({ prefix: 'x%' })).objects).toEqual([]);
    await store.delete(['backups/2026-12-01/parts/1.gz', 'backups/2026-12-02/manifest.json']);
    expect((await store.list({ prefix: 'backups/' })).objects.map((o) => o.key)).toEqual(['backups/2026-12-02/parts/1.gz']);
  });
});

describe('未绑定 R2 的 Worker：附件与备份落 D1', () => {
  it('上传/下载附件、缩略图、备份分片与清理都可用', async () => {
    const h = await makeHarness({ files: false });
    const a = await setupOwner(h);
    const id = crypto.randomUUID();
    const sha = await sha256Hex(PNG_BYTES);
    const put = await h.request(`/api/v1/files/${id}?kind=orig`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': sha },
      body: PNG_BYTES,
    });
    expect(put.status).toBe(200);
    const got = await h.request(`/api/v1/files/${id}?kind=orig`, { token: a.token });
    expect(got.status).toBe(200);
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(PNG_BYTES);
    const thumb = await h.request(`/api/v1/files/${id}?kind=thumb`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': sha },
      body: PNG_BYTES,
    });
    expect(thumb.status).toBe(200);

    const part = await h.request('/api/v1/backups/2026-12-21/parts/1', {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'application/gzip', 'x-content-sha256': await sha256Hex('backup') },
      body: 'backup',
    });
    expect(part.status).toBe(200);
    const done = await h.request('/api/v1/backups/2026-12-21/complete', {
      method: 'POST',
      token: a.token,
      body: JSON.stringify({ parts: [{ n: 1, sha256: await sha256Hex('backup'), bytes: 6 }], counts: { notes: 1 } }),
    });
    expect(done.status).toBe(200);
    const list = (await (await h.request('/api/v1/backups', { token: a.token })).json()) as { backups: Array<{ date: string; hasManifest: boolean }> };
    expect(list.backups).toEqual([{ date: '2026-12-21', parts: 1, hasManifest: true }]);

    const del = await h.request('/api/v1/account', {
      method: 'DELETE',
      token: a.token,
      body: JSON.stringify({ confirm: 'DELETE', password: OWNER_PASSWORD }),
    });
    expect(del.status).toBe(200);
    const rows = h.db.db.prepare('SELECT COUNT(*) AS n FROM blobs').get() as { n: number };
    expect(rows.n).toBe(0);
  });
});
