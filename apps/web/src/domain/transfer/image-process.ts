/** 浏览器端图片处理（按需动态加载）：缩放长边 ≤ 2560、去 EXIF、生成 480 缩略图、SHA-256 与本地落盘 */
import { uuidv7 } from '@note/core';
import { COPY } from '../../design/copy.ts';
import {
  MAX_INPUT_BYTES,
  MAX_IMAGE_SIDE,
  MAX_ORIG_BYTES,
  MAX_THUMB_BYTES,
  THUMB_SIDE,
  fitDimensions,
  sniffImageMime,
  validateImageBytes,
  type AllowedImageMime,
} from './attachment-format.ts';
import { sha256Hex } from './hash.ts';
import { putLocalBlob } from './attachment-blobs.ts';
import { saveAttachmentRecord, type AttachmentRecord } from './attachment-registry.ts';

export interface ProcessedImage {
  record: AttachmentRecord;
  previewUrl: string;
}

interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

async function decodeImage(blob: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() };
    } catch {
      // 回退到 HTMLImageElement
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(COPY.imageUnsupported));
      el.src = url;
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

function canvasBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), mime, quality));
}

async function encodeScaled(
  decoded: Decoded,
  maxSide: number,
  mime: string,
  quality: number | undefined,
): Promise<Blob> {
  const dims = fitDimensions(decoded.width, decoded.height, maxSide);
  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(COPY.imageProcessFailed);
  ctx.drawImage(decoded.source, 0, 0, dims.width, dims.height);
  const blob = await canvasBlob(canvas, mime, quality);
  if (!blob) throw new Error(COPY.imageProcessFailed);
  return blob;
}

async function encodeOrig(decoded: Decoded, mime: AllowedImageMime, gifBytes: Uint8Array | null): Promise<Blob> {
  if (gifBytes) {
    if (gifBytes.length > MAX_ORIG_BYTES) throw new Error(COPY.imageTooLarge);
    return new Blob([gifBytes as unknown as BlobPart], { type: mime });
  }
  const qualities = mime === 'image/png' ? [undefined] : [0.9, 0.75, 0.6];
  let blob: Blob | null = null;
  for (const q of qualities) {
    blob = await encodeScaled(decoded, MAX_IMAGE_SIDE, mime, q);
    if (blob.size <= MAX_ORIG_BYTES) break;
  }
  if (!blob || blob.size > MAX_ORIG_BYTES) throw new Error(COPY.imageTooLarge);
  return blob;
}

async function encodeThumb(decoded: Decoded): Promise<{ blob: Blob; mime: string }> {
  for (const quality of [0.8, 0.6, 0.45]) {
    let blob = await encodeScaled(decoded, THUMB_SIDE, 'image/webp', quality);
    let mime = 'image/webp';
    if (blob.size > MAX_THUMB_BYTES) {
      const jpeg = await encodeScaled(decoded, THUMB_SIDE, 'image/jpeg', quality);
      if (jpeg.size < blob.size) {
        blob = jpeg;
        mime = 'image/jpeg';
      }
    }
    if (blob.size <= MAX_THUMB_BYTES) return { blob, mime };
  }
  throw new Error(COPY.imageProcessFailed);
}

export async function processImageBlob(blob: Blob): Promise<ProcessedImage> {
  if (blob.size > MAX_INPUT_BYTES) throw new Error(COPY.imageTooLarge);
  const inputBytes = new Uint8Array(await blob.arrayBuffer());
  const sniffed = sniffImageMime(inputBytes);
  if (!sniffed) throw new Error(COPY.imageUnsupported);
  if (inputBytes.length === 0) throw new Error(COPY.imageUnsupported);

  const decoded = await decodeImage(new Blob([inputBytes as unknown as BlobPart], { type: sniffed }));
  try {
    const origBlob = await encodeOrig(decoded, sniffed, sniffed === 'image/gif' ? inputBytes : null);
    const thumb = await encodeThumb(decoded);
    const origBytes = new Uint8Array(await origBlob.arrayBuffer());
    const thumbBytes = new Uint8Array(await thumb.blob.arrayBuffer());
    const origCheck = validateImageBytes(origBytes, sniffed, 'orig');
    if (!origCheck.ok) throw new Error(COPY.imageUnsupported);
    const thumbCheck = validateImageBytes(thumbBytes, thumb.mime, 'thumb');
    if (!thumbCheck.ok) throw new Error(COPY.imageProcessFailed);

    const id = uuidv7();
    const record: AttachmentRecord = {
      id,
      mime: sniffed,
      bytes: origBytes.length,
      sha256: await sha256Hex(origBytes),
      thumbMime: thumbCheck.mime,
      thumbBytes: thumbBytes.length,
      thumbSha256: await sha256Hex(thumbBytes),
      width: decoded.width,
      height: decoded.height,
      createdAt: Date.now(),
      uploadedOrig: false,
      uploadedThumb: false,
      noteId: null,
      docId: null,
    };
    await putLocalBlob(id, 'orig', origBlob);
    await putLocalBlob(id, 'thumb', thumb.blob);
    saveAttachmentRecord(record);
    return { record, previewUrl: URL.createObjectURL(origBlob) };
  } finally {
    decoded.release();
  }
}

export async function processImageFile(file: File): Promise<ProcessedImage> {
  return processImageBlob(file);
}
