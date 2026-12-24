/** 附件上传队列与懒加载缓存（先传文件再推笔记；落盘前按 SHA-256 校验） */
import { downloadFile, uploadFile } from '../api/api.ts';
import { readAutoLoadImages } from '../domain/prefs/networkPrefs.ts';
import { COPY } from '../design/copy.ts';
import { sha256Hex } from '../domain/transfer/hash.ts';
import { getCachedBlob, getLocalBlob, putCachedBlob } from '../domain/transfer/attachment-blobs.ts';
import {
  getKnownAttachmentSha,
  listPendingAttachments,
  markAttachmentUploaded,
  rememberAttachmentSha,
} from '../domain/transfer/attachment-registry.ts';

function baseUrl(): string {
  try {
    return localStorage.getItem('note.serverBase') ?? '';
  } catch {
    return '';
  }
}

async function blobBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

/** 上传所有未完成附件；单个失败保留待传状态，不抛错阻断同步 */
export async function flushAttachments(baseUrlOverride?: string): Promise<number> {
  const base = baseUrlOverride ?? baseUrl();
  if (!base || !navigator.onLine) return 0;
  let uploaded = 0;
  for (const rec of listPendingAttachments()) {
    try {
      if (!rec.uploadedOrig) {
        const orig = await getLocalBlob(rec.id, 'orig');
        if (!orig) continue;
        const bytes = await blobBytes(orig);
        const res = await uploadFile(base, rec.id, 'orig', bytes, rec.mime, rec.sha256);
        if (!res.ok) continue;
        markAttachmentUploaded(rec.id, 'orig');
        uploaded += 1;
      }
      if (!rec.uploadedThumb) {
        const thumb = await getLocalBlob(rec.id, 'thumb');
        if (!thumb) continue;
        const bytes = await blobBytes(thumb);
        const res = await uploadFile(base, rec.id, 'thumb', bytes, rec.thumbMime, rec.thumbSha256);
        if (!res.ok) continue;
        markAttachmentUploaded(rec.id, 'thumb');
        uploaded += 1;
      }
    } catch {
      // 保持待传，下次同步前重试
    }
  }
  return uploaded;
}

/** 设置里关闭「自动加载网络图片」且本机/缓存都没有时抛出：界面据此显示占位与手动加载按钮 */
export class ImageNetworkBlockedError extends Error {
  constructor() {
    super('自动加载网络图片已关闭');
    this.name = 'ImageNetworkBlockedError';
  }
}

const urlCache = new Map<string, string>();

/** 取缩略图/原图的可显示 URL：本地 Blob → SHA 缓存 → 下载并校验（不符重下一次）
 *  `allowNetwork=true` 表示用户点击占位后的单次手动加载，不受「自动加载网络图片」开关限制 */
export async function loadAttachmentUrl(
  id: string,
  kind: 'orig' | 'thumb',
  options: { allowNetwork?: boolean } = {},
): Promise<string> {
  const key = `${id}:${kind}`;
  const cached = urlCache.get(key);
  if (cached) return cached;

  const local = await getLocalBlob(id, kind).catch(() => null);
  if (local) {
    const url = URL.createObjectURL(local);
    urlCache.set(key, url);
    return url;
  }
  const expectedSha = getKnownAttachmentSha(id, kind);
  if (expectedSha) {
    const hit = await getCachedBlob(expectedSha).catch(() => null);
    if (hit) {
      const url = URL.createObjectURL(hit);
      urlCache.set(key, url);
      return url;
    }
  }

  if (!options.allowNetwork && !readAutoLoadImages()) throw new ImageNetworkBlockedError();

  const base = baseUrl();
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await downloadFile(base, id, kind);
      const actualSha = await sha256Hex(res.bytes);
      const declared = res.sha256 || expectedSha;
      if (declared && actualSha !== declared) {
        lastError = new Error(COPY.imageVerifyFailed);
        continue;
      }
      const blob = new Blob([res.bytes as unknown as BlobPart], { type: res.mime });
      await putCachedBlob(actualSha, blob).catch(() => undefined);
      rememberAttachmentSha(id, kind, actualSha);
      const url = URL.createObjectURL(blob);
      urlCache.set(key, url);
      return url;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('附件加载失败');
}
