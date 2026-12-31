/** 文档图片附件规则（M68-03）：正文提取 attachment id、批量限额与 data URL 转换。纯函数 / 无 UI 依赖。 */
import { DOC_LIMITS } from '@note/core';

export const DOCS_IMAGE_LIMITS = {
  maxSingleBytes: 10 * 1024 * 1024,
  maxPerBatch: 20,
  maxTotalBytes: 20 * 1024 * 1024,
  maxDocAttachments: DOC_LIMITS.attachmentIds,
} as const;

const ATTACHMENT_RE = /attachment:(?!\/\/)([A-Za-z0-9][A-Za-z0-9_-]*)/g;

/** 从 Markdown 正文提取 `attachment:<id>`（按首次出现顺序去重；包含图片与链接引用） */
export function extractAttachmentIds(markdown: string): string[] {
  const out: string[] = [];
  ATTACHMENT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTACHMENT_RE.exec(markdown)) !== null) {
    const id = m[1];
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

export interface CandidateFile {
  name: string;
  size: number;
  type: string;
}

export type RejectReason = 'too_large' | 'not_image' | 'too_many' | 'total_too_large' | 'attachment_limit';

export interface ImageBatchPlan<T extends CandidateFile = CandidateFile> {
  accepted: T[];
  rejected: Array<{ file: T; reason: RejectReason }>;
}

/**
 * 规划一次图片批量导入：单张 ≤10MB、单次 ≤20 张、合计 ≤20MB、剩余附件名额 ≤30。
 * 按顺序接收，超出预算的跳过并给出原因，不静默截断。
 */
export function planImageBatch<T extends CandidateFile>(files: readonly T[], existingAttachments: number): ImageBatchPlan<T> {
  const accepted: T[] = [];
  const rejected: Array<{ file: T; reason: RejectReason }> = [];
  let total = 0;
  const room = Math.max(0, DOCS_IMAGE_LIMITS.maxDocAttachments - existingAttachments);
  for (const file of files) {
    if (!file.type.startsWith('image/')) {
      rejected.push({ file, reason: 'not_image' });
      continue;
    }
    if (file.size > DOCS_IMAGE_LIMITS.maxSingleBytes) {
      rejected.push({ file, reason: 'too_large' });
      continue;
    }
    if (accepted.length >= DOCS_IMAGE_LIMITS.maxPerBatch) {
      rejected.push({ file, reason: 'too_many' });
      continue;
    }
    if (accepted.length >= room) {
      rejected.push({ file, reason: 'attachment_limit' });
      continue;
    }
    if (total + file.size > DOCS_IMAGE_LIMITS.maxTotalBytes) {
      rejected.push({ file, reason: 'total_too_large' });
      continue;
    }
    total += file.size;
    accepted.push(file);
  }
  return { accepted, rejected };
}

export function attachmentImageMarkdown(id: string, alt: string): string {
  const safeAlt = alt.replace(/[[\]\r\n]/g, ' ').replace(/\s+/g, ' ').trim() || '图片';
  return `![${safeAlt}](attachment:${id})`;
}

const DATA_URL_RE = /<img\b[^>]*\bsrc=["']data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)["'][^>]*>/gi;

/** 提取 HTML 中的内嵌 data: 图片并返回去掉这些 img 标签后的 HTML（避免浏览器/转换器丢弃大段数据） */
export function extractDataImages(html: string): { images: Array<{ mime: string; base64: string; name: string }>; rest: string } {
  const images: Array<{ mime: string; base64: string; name: string }> = [];
  const rest = html.replace(DATA_URL_RE, (_all, mime: string, b64: string) => {
    images.push({ mime: mime.toLowerCase(), base64: b64.replace(/\s+/g, ''), name: `粘贴图片-${images.length + 1}` });
    return '';
  });
  return { images, rest };
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function dataImageToFile(image: { mime: string; base64: string; name: string }): File {
  const bytes = base64ToBytes(image.base64);
  return new File([bytes as unknown as BlobPart], image.name, { type: image.mime });
}
