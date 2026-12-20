/** 每周逻辑备份执行器：生成分片 → 上传 R2 → 记录 lastBackupAt */
import type { NoteStore } from '@note/sync';
import { backupDateOf, buildBackupParts, type AttachmentMetaResolver } from '../domain/transfer/backup.ts';
import { uploadBackup } from '../api/api.ts';

export interface BackupRunResult {
  ok: boolean;
  date: string;
  parts: number;
  message?: string;
}

export async function runLogicalBackup(
  baseUrl: string,
  store: NoteStore,
  opts: { now?: number; attachmentMeta?: AttachmentMetaResolver } = {},
): Promise<BackupRunResult> {
  const now = opts.now ?? Date.now();
  const date = backupDateOf(now);
  const built = await buildBackupParts(store, {
    exportedAt: new Date(now).toISOString(),
    ...(opts.attachmentMeta ? { attachmentMeta: opts.attachmentMeta } : {}),
  });
  const res = await uploadBackup(baseUrl, date, built.parts, built.manifest);
  if (!res.ok) return { ok: false, date, parts: built.parts.length, message: res.message ?? '云端备份失败' };
  const meta = store.getMeta();
  store.putMeta({ ...meta, lastBackupAt: now });
  return { ok: true, date, parts: built.parts.length };
}
