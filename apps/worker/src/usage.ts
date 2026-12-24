/** 空间用量（M34-01）：设置页「空间」行展示已用/上限的估算；避免扫描 blob 大字段，按卡片/附件元数据估算 */
import type { Env } from './types.ts';

/** Cloudflare D1 免费层约 5GB（实际按账号里的 Cloudflare 计费为准） */
export const FREE_TIER_DB_BYTES = 5 * 1024 * 1024 * 1024;

export interface UsageInfo {
  notes: number;
  deletedNotes: number;
  attachments: number;
  attachmentBytes: number;
  approxDbBytes: number;
  limitBytes: number;
  freeTierNote: string;
}

export async function handleUsage(env: Env): Promise<Response> {
  const db = env.DB;
  const notesRow = await db
    .prepare(
      `SELECT COUNT(*) AS n,
              COALESCE(SUM(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS deleted,
              COALESCE(SUM(LENGTH(CAST(content AS BLOB)) + LENGTH(attachments_json) + 96), 0) AS bytes
       FROM notes`,
    )
    .first<{ n: number; deleted: number; bytes: number }>();
  const revRow = await db
    .prepare(
      `SELECT COALESCE(SUM(LENGTH(CAST(content AS BLOB)) + LENGTH(attachments_json) + 80), 0) AS bytes,
              COUNT(*) AS n
       FROM note_revisions`,
    )
    .first<{ bytes: number; n: number }>();
  const attRow = await db
    .prepare('SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS bytes FROM attachments')
    .first<{ n: number; bytes: number }>();
  const auxRow = await db
    .prepare(
      `SELECT (SELECT LENGTH(value_json) FROM settings WHERE id = 1) AS settings_bytes,
              (SELECT COUNT(*) FROM changes) AS changes,
              (SELECT COUNT(*) FROM mutation_results) AS mutations,
              COALESCE((SELECT SUM(LENGTH(CAST(title AS BLOB)) + LENGTH(CAST(description AS BLOB)) + LENGTH(CAST(COALESCE(icon, '') AS BLOB)) + 120) FROM knowledge_bases), 0) +
              COALESCE((SELECT SUM(LENGTH(CAST(title AS BLOB)) + LENGTH(CAST(content AS BLOB)) + LENGTH(attachments_json) + LENGTH(CAST(COALESCE(icon, '') AS BLOB)) + 140) FROM docs), 0) AS docs_bytes`,
    )
    .first<{ settings_bytes: number | null; changes: number; mutations: number; docs_bytes: number }>();

  const approxDbBytes =
    (notesRow?.bytes ?? 0) +
    (revRow?.bytes ?? 0) +
    (attRow?.bytes ?? 0) +
    (auxRow?.settings_bytes ?? 0) +
    (auxRow?.changes ?? 0) * 64 +
    (auxRow?.mutations ?? 0) * 128 +
    (auxRow?.docs_bytes ?? 0);

  const info: UsageInfo = {
    notes: notesRow?.n ?? 0,
    deletedNotes: notesRow?.deleted ?? 0,
    attachments: attRow?.n ?? 0,
    attachmentBytes: attRow?.bytes ?? 0,
    approxDbBytes,
    limitBytes: FREE_TIER_DB_BYTES,
    freeTierNote: '按 Cloudflare D1 免费层约 5 GB 估算，实际用量以 Cloudflare 控制台为准。',
  };
  return new Response(JSON.stringify(info), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } });
}
