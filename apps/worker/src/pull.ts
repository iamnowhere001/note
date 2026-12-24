/**
 * pull（协议 v3 / ADR-0023；文档域能力协商 / ADR-0050）：
 * changes 只存索引（entity_type/entity_id/op/rev/created_at）。按 seq 取原始页（nextCursor/hasMore 按原始行计算），
 * 同一页按实体去重后仅组装客户端能力声明内的实体，并按 512KB 字节预算截断且至少返回 1 个实体保证前进。
 * 物理清理后已不存在的实体直接跳过（客户端超出保留下限时由 reset 走快照重建）。
 */
import { DOC_LIMITS, type SyncEntityType } from '@note/core';
import { jsonBytes } from './bytes.ts';
import { docSnapshotOf, kbSnapshotOf, type DocRow, type KbRow } from './docs-rows.ts';
import { normalizeEntities } from './entities.ts';
import type { NoteRow, SettingRow } from './notes.ts';
import { snapshotOf } from './notes.ts';
import { LIMITS, type Env } from './types.ts';

export interface ChangeOut {
  seq: number;
  entityType: SyncEntityType;
  entityId: string;
  op: string;
  rev: number;
  note?: Record<string, unknown>;
  setting?: Record<string, unknown>;
  kb?: Record<string, unknown>;
  doc?: Record<string, unknown>;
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

export async function handlePull(
  env: Env,
  after: number,
  requestedLimit: number,
  entitiesInput?: unknown,
): Promise<PullResponse> {
  const entities = normalizeEntities(entitiesInput);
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
  const rawHasMore = rows.results.length > limit;
  const rawPage = rows.results.slice(0, limit);
  const rawLast = rawPage[rawPage.length - 1];

  // 同一页内按实体去重：保留 seq 最大的一条（同一实体只给最新 rev）
  const dedup = new Map<string, ChangeRow>();
  for (const r of rawPage) dedup.set(`${r.entity_type}\u0000${r.entity_id}`, r);
  const ordered = [...dedup.values()].filter((r) => entities.includes(r.entity_type as SyncEntityType)).sort((a, b) => a.seq - b.seq);

  const noteIds = ordered.filter((r) => r.entity_type === 'note').map((r) => r.entity_id);
  const notes = new Map<string, NoteRow>();
  if (noteIds.length > 0) {
    const ph = noteIds.map(() => '?').join(',');
    const res = await env.DB.prepare(`SELECT * FROM notes WHERE id IN (${ph})`).bind(...noteIds).all<NoteRow>();
    for (const n of res.results) notes.set(n.id, n);
  }
  const kbIds = ordered.filter((r) => r.entity_type === 'kb').map((r) => r.entity_id);
  const kbs = new Map<string, KbRow>();
  if (kbIds.length > 0) {
    const ph = kbIds.map(() => '?').join(',');
    const res = await env.DB.prepare(`SELECT * FROM knowledge_bases WHERE id IN (${ph})`).bind(...kbIds).all<KbRow>();
    for (const k of res.results) kbs.set(k.id, k);
  }
  const docIds = ordered.filter((r) => r.entity_type === 'doc').map((r) => r.entity_id);
  const docs = new Map<string, DocRow>();
  if (docIds.length > 0) {
    const ph = docIds.map(() => '?').join(',');
    const res = await env.DB.prepare(`SELECT * FROM docs WHERE id IN (${ph})`).bind(...docIds).all<DocRow>();
    for (const d of res.results) docs.set(d.id, d);
  }
  const hasSetting = ordered.some((r) => r.entity_type === 'setting');
  const settingRow = hasSetting
    ? await env.DB.prepare('SELECT * FROM settings WHERE id = 1').first<SettingRow>()
    : null;

  const budget = DOC_LIMITS.pullPageBytes;
  const changes: ChangeOut[] = [];
  let usedBytes = 0;
  let truncated = false;
  for (const r of ordered) {
    const change = buildChange(r);
    if (!change) continue;
    const size = jsonBytes(change) + 1;
    if (changes.length > 0 && usedBytes + size > budget) {
      truncated = true;
      break;
    }
    changes.push(change);
    usedBytes += size;
  }

  const lastIncluded = changes[changes.length - 1];
  return {
    changes,
    nextCursor: truncated && lastIncluded ? lastIncluded.seq : rawLast ? rawLast.seq : from,
    hasMore: truncated ? true : rawHasMore,
    minCursor,
    limits: { ...LIMITS },
  };

  function buildChange(r: ChangeRow): ChangeOut | null {
    if (r.entity_type === 'setting') {
      if (!settingRow) return null;
      return {
        seq: r.seq,
        entityType: 'setting',
        entityId: r.entity_id,
        op: r.op,
        rev: settingRow.rev,
        setting: { value: JSON.parse(settingRow.value_json) as Record<string, unknown>, rev: settingRow.rev },
      };
    }
    if (r.entity_type === 'kb') {
      const row = kbs.get(r.entity_id);
      if (!row) {
        if (r.op === 'delete') return { seq: r.seq, entityType: 'kb', entityId: r.entity_id, op: 'delete', rev: r.rev };
        return null;
      }
      const snap = kbSnapshotOf(row);
      return { seq: r.seq, entityType: 'kb', entityId: r.entity_id, op: r.op, rev: snap.rev, kb: snap as unknown as Record<string, unknown> };
    }
    if (r.entity_type === 'doc') {
      const row = docs.get(r.entity_id);
      if (!row) {
        if (r.op === 'delete') return { seq: r.seq, entityType: 'doc', entityId: r.entity_id, op: 'delete', rev: r.rev };
        return null;
      }
      const snap = docSnapshotOf(row);
      return { seq: r.seq, entityType: 'doc', entityId: r.entity_id, op: r.op, rev: snap.rev, doc: snap as unknown as Record<string, unknown> };
    }
    const row = notes.get(r.entity_id);
    if (!row) {
      // 彻底删除（ADR-0029）：主表已无行，仅下发 op=delete 让各设备删除本地副本
      if (r.op === 'delete') {
        return { seq: r.seq, entityType: 'note', entityId: r.entity_id, op: 'delete', rev: r.rev };
      }
      return null;
    }
    const snap = snapshotOf(row);
    return {
      seq: r.seq,
      entityType: 'note',
      entityId: r.entity_id,
      op: r.op,
      rev: snap.rev,
      note: snap as unknown as Record<string, unknown>,
    };
  }
}
