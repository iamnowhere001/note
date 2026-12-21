/** 本机存储概况：浏览器配额估算、持久存储状态与图片缓存统计（设置 · 缓存页读取） */
import { attachmentCacheStats } from './attachment-blobs.ts';

export interface StorageFacts {
  /** 整个站点已用字节数；浏览器不支持估算时为 null */
  usage: number | null;
  /** 浏览器给站点的配额字节数；不可知时为 null */
  quota: number | null;
  /** 是否已获得持久存储保护；不可知时为 null */
  persisted: boolean | null;
  /** 当前环境能否申请持久存储 */
  persistSupported: boolean;
  /** 图片缓存条目数；IndexedDB 不可用时为 null */
  imageCount: number | null;
  imageBytes: number | null;
}

function storageManager(): StorageManager | undefined {
  if (typeof navigator === 'undefined') return undefined;
  return navigator.storage;
}

export async function readStorageFacts(): Promise<StorageFacts> {
  const sm = storageManager();
  const [estimate, persisted, images] = await Promise.all([
    sm && typeof sm.estimate === 'function' ? sm.estimate().catch(() => null) : Promise.resolve(null),
    sm && typeof sm.persisted === 'function' ? sm.persisted().catch(() => null) : Promise.resolve(null),
    attachmentCacheStats().catch(() => null),
  ]);
  return {
    usage: typeof estimate?.usage === 'number' ? estimate.usage : null,
    quota: typeof estimate?.quota === 'number' ? estimate.quota : null,
    persisted: typeof persisted === 'boolean' ? persisted : null,
    persistSupported: !!sm && typeof sm.persist === 'function',
    imageCount: images ? images.count : null,
    imageBytes: images ? images.bytes : null,
  };
}

export async function requestPersistence(): Promise<boolean> {
  const sm = storageManager();
  if (!sm || typeof sm.persist !== 'function') return false;
  try {
    return await sm.persist();
  } catch {
    return false;
  }
}