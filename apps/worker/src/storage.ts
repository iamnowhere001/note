/** 对象存储选择：有 R2 绑定优先用 R2（兼容已有部署），否则用 D1 分块存储（免费层不绑卡）。 */
import { D1BlobStore } from './blobs.ts';
import type { Env, R2BucketLike } from './types.ts';

const d1Stores = new WeakMap<object, D1BlobStore>();

export function storeOf(env: Env): R2BucketLike {
  if (env.FILES) return env.FILES;
  let store = d1Stores.get(env.DB);
  if (!store) {
    store = new D1BlobStore(env.DB);
    d1Stores.set(env.DB, store);
  }
  return store;
}
