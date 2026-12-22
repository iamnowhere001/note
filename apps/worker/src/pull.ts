/**
 * pull（协议 v3 / ADR-0023）：changes 只存索引（entity_type/entity_id/op/rev/created_at）。
 * 按 seq 取一页后按实体去重（同一页同一卡片只给最新 rev），再 JOIN 当前主表返回完整快照；
 * 物理清理后已不存在的实体直接跳过（客户端超出保留下限时由 reset 走快照重建）。
 */
import type { NoteRow, SettingRow } from './notes.ts';
import { snapshotOf } from './notes.ts';
import { LIMITS, type Env } from './types.ts';

export interface ChangeOut {
  seq: number;
  entityType: 'note' | 'setting';
  entityId: string;
  op: string;
  rev: number;
  note?: Record<string, unknown>;
  setting?: Record<string, unknown>;
}

interface ChangeRow {
  seq: number;
  entity_type: string;
  entity_id: string;
  op: string;
  rev: number;
  created_at: number;
}

export interface PullResponse {
  changes: ChangeOut[];
  nextCursor: number;
  hasMore: boolean;
  minCursor: number;
  reset?: boolean;
  limits: { push: number; pull: number };
}

export async function minCursorOf(db: Env['DB']): Promise<number> {
  const row = await db.prepare('SELECT MIN(seq) AS seq FROM changes').first<{ seq: number | null }>();
  return row?.seq ? row.seq - 1 : 0;
}

export async function handlePull(env: Env, after: number, requestedLimit: number): Promise<PullResponse> {
  const limit = Math.max(1, Math.min(LIMITS.pull, Number.isFinite(requestedLimit) ? Math.floor(requestedLimit) : LIMITS.pull));
  const from = Math.max(0, Math.floor(after));
  const minCursor = await minCursorOf(env.DB);
  if (from < minCursor) {
    // 本地游标之前的历史已被裁掉：要求客户端清空本地并改走快照
    return { changes: [], nextCursor: from, hasMore: false, minCursor, reset: true, limits: { ...LIMITS } };
  }
  const rows = await env.DB.prepare(
    'SELECT seq, entity_type, entity_id, op, rev, created_at FROM changes WHERE seq > ? ORDER BY seq ASC LIMIT ?',
  )
    .bind(from, limit + 1)
    .all<ChangeRow>();
  const hasMore = rows.results.length > limit;
  const page = rows.results.slice(0, limit);
  const last = page[page.length - 1];

  // 同一页内按实体去重：保留 seq 最大的一条（同一卡片只给最新 rev）
  const dedup = new Map<string, ChangeRow>();
  for (const r of page) dedup.set(`${r.entity_type}\u0000${r.entity_id}`, r);
  const ordered = [...dedup.values()].sort((a, b) => a.seq - b.seq);

  const noteIds = ordered.filter((r) => r.entity_type === 'note').map((r) => r.entity_id);
  const notes = new Map<string, NoteRow>();
  if (noteIds.length > 0) {
    const ph = noteIds.map(() => '?').join(',');
    const res = await env.DB.prepare(`SELECT * FROM notes WHERE id IN (${ph})`).bind(...noteIds).all<NoteRow>();
    for (const n of res.results) notes.set(n.id, n);
  }
  const hasSetting = ordered.some((r) => r.entity_type === 'setting');
  const settingRow = hasSetting
    ? await env.DB.prepare('SELECT * FROM settings WHERE id = 1').first<SettingRow>()
    : null;

  const changes: ChangeOut[] = [];
  for (const r of ordered) {
    if (r.entity_type === 'setting') {
      if (!settingRow) continue;
      changes.push({
        seq: r.seq,
        entityType: 'setting',
        entityId: r.entity_id,
        op: r.op,
        rev: settingRow.rev,
        setting: { value: JSON.parse(settingRow.value_json) as Record<string, unknown>, rev: settingRow.rev },
      });
      continue;
    }
    const row = notes.get(r.entity_id);
    if (!row) {
      // 彻底删除（ADR-0029）：主表已无行，仅下发 op=delete 让各设备删除本地副本
      if (r.op === 'delete') {
        changes.push({ seq: r.seq, entityType: 'note', entityId: r.entity_id, op: 'delete', rev: r.rev });
      }
      continue;
    }
    const snap = snapshotOf(row);
    changes.push({
      seq: r.seq,
      entityType: 'note',
      entityId: r.entity_id,
      op: r.op,
      rev: snap.rev,
      note: snap as unknown as Record<string, unknown>,
    });
  }
  return {
    changes,
    nextCursor: last ? last.seq : from,
    hasMore,
    minCursor,
    limits: { ...LIMITS },
  };
}
