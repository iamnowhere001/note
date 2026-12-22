/**
 * 快照（协议 v3 / ADR-0023）：GET /api/v1/sync/snapshot?after=&limit=
 * 按 id 游标翻页返回当前全部卡片（含回收站墓碑）与设置；snapshotCursor 为开始时的最大 seq，
 * 客户端应用完快照后从该游标继续增量拉取。
 */
import type { NoteRow, SettingRow } from './notes.ts';
import { snapshotOf } from './notes.ts';
import { LIMITS, type Env } from './types.ts';

export const MAX_SNAPSHOT_PAGE = 100;

export interface SnapshotResponse {
  notes: Record<string, unknown>[];
  setting: { value: Record<string, unknown>; rev: number } | null;
  nextAfter: string | null;
  hasMore: boolean;
  snapshotCursor: number;
  limits: { push: number; pull: number };
}

export async function handleSnapshot(env: Env, after: string | null, requestedLimit: number): Promise<SnapshotResponse> {
  const limit = Math.max(1, Math.min(MAX_SNAPSHOT_PAGE, Number.isFinite(requestedLimit) ? Math.floor(requestedLimit) : MAX_SNAPSHOT_PAGE));
  const from = after ?? '';
  const rows = await env.DB.prepare('SELECT * FROM notes WHERE id > ? ORDER BY id ASC LIMIT ?')
    .bind(from, limit + 1)
    .all<NoteRow>();
  const hasMore = rows.results.length > limit;
  const page = rows.results.slice(0, limit);
  const last = page[page.length - 1];
  const cursorRow = await env.DB.prepare('SELECT COALESCE(MAX(seq), 0) AS seq FROM changes').first<{ seq: number }>();
  const settingRow = await env.DB.prepare('SELECT * FROM settings WHERE id = 1').first<SettingRow>();
  return {
    notes: page.map((r) => snapshotOf(r) as unknown as Record<string, unknown>),
    setting: settingRow ? { value: JSON.parse(settingRow.value_json) as Record<string, unknown>, rev: settingRow.rev } : null,
    nextAfter: hasMore && last ? last.id : null,
    hasMore,
    snapshotCursor: cursorRow?.seq ?? 0,
    limits: { ...LIMITS },
  };
}
