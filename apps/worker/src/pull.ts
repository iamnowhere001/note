/** pull（v3.0 §6.5）：游标之后按 seq 升序；changes 永不裁剪，minCursor 恒为 0（P2 预留） */
import type { Env } from './types.ts';
import { LIMITS } from './types.ts';

export interface ChangeOut {
  seq: number;
  entityType: 'note' | 'setting';
  entityId: string;
  op: string;
  rev: number;
  /** entityType=note 时为完整快照 */
  note?: Record<string, unknown>;
  /** entityType=setting 时为 { value, rev } */
  setting?: Record<string, unknown>;
}

interface ChangeRow {
  seq: number;
  entity_type: string;
  entity_id: string;
  op: string;
  rev: number;
  payload: string;
  created_at: number;
}

export interface PullResponse {
  changes: ChangeOut[];
  nextCursor: number;
  hasMore: boolean;
  minCursor: number;
  limits: { push: number; pull: number };
}

export async function handlePull(env: Env, after: number, requestedLimit: number): Promise<PullResponse> {
  const limit = Math.max(1, Math.min(LIMITS.pull, Number.isFinite(requestedLimit) ? Math.floor(requestedLimit) : LIMITS.pull));
  const from = Math.max(0, Math.floor(after));
  const rows = await env.DB.prepare('SELECT seq, entity_type, entity_id, op, rev, payload, created_at FROM changes WHERE seq > ? ORDER BY seq ASC LIMIT ?')
    .bind(from, limit + 1)
    .all<ChangeRow>();
  const hasMore = rows.results.length > limit;
  const page = rows.results.slice(0, limit);
  const changes: ChangeOut[] = page.map((r) => {
    const payload = JSON.parse(r.payload) as Record<string, unknown>;
    if (r.entity_type === 'setting') {
      return { seq: r.seq, entityType: 'setting', entityId: r.entity_id, op: r.op, rev: r.rev, setting: payload };
    }
    return { seq: r.seq, entityType: 'note', entityId: r.entity_id, op: r.op, rev: r.rev, note: payload };
  });
  const last = page[page.length - 1];
  return {
    changes,
    nextCursor: last ? last.seq : from,
    hasMore,
    minCursor: 0,
    limits: { ...LIMITS },
  };
}
