import { describe, expect, it } from 'vitest';
import {
  attachmentMetaOf,
  isAttachmentReady,
  listPendingAttachments,
  markAttachmentUploaded,
  saveAttachmentRecord,
} from './attachment-registry.ts';

describe('附件就绪状态与上传队列登记', () => {
  it('本地登记但未上传完成的卡片附件不就绪；未知 id 视为远端已有', () => {
    const id = crypto.randomUUID();
    saveAttachmentRecord({
      id,
      mime: 'image/png',
      bytes: 10,
      sha256: 'a'.repeat(64),
      thumbMime: 'image/webp',
      thumbBytes: 5,
      thumbSha256: 'b'.repeat(64),
      width: 100,
      height: 80,
      createdAt: 1,
      uploadedOrig: false,
      uploadedThumb: false,
      noteId: null,
    });
    expect(isAttachmentReady([])).toBe(true);
    expect(isAttachmentReady([crypto.randomUUID()])).toBe(true);
    expect(isAttachmentReady([id])).toBe(false);
    expect(listPendingAttachments().map((r) => r.id)).toContain(id);
    markAttachmentUploaded(id, 'orig');
    expect(isAttachmentReady([id])).toBe(false);
    markAttachmentUploaded(id, 'thumb');
    expect(isAttachmentReady([id])).toBe(true);
    expect(listPendingAttachments().map((r) => r.id)).not.toContain(id);
    expect(attachmentMetaOf(id)).toEqual({ mime: 'image/png', bytes: 10, sha256: 'a'.repeat(64), thumbSha256: 'b'.repeat(64) });
  });
});
