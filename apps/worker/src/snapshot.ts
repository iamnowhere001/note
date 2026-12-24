/**
 * 快照（协议 v3 / ADR-0023；文档域 / ADR-0050）：GET /api/v1/sync/snapshot?after=&limit=&entities=&kbAfter=&docsAfter=
 * 按 id keyset 游标翻页返回当前实体（含回收站墓碑）；snapshotCursor 为开始时的最大 seq，
 * 客户端应用完快照后从该游标继续增量拉取。单页有效载荷 ≤512KB（至少 1 个实体保证前进），原有条数上限保留。
 */
import { DOC_LIMITS, type SyncEntityType } from '@note/core';
import { jsonBytes } from './bytes.ts';
import { docSnapshotOf, kbSnapshotOf, type DocRow, type KbRow } from './docs-rows.ts';
import { normalizeEntities } from './entities.ts';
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
  knowledgeBases?: Record<string, unknown>[];
  docs?: Record<string, unknown>[];
  kbNextAfter?: string | null;
  docsNextAfter?: string | null;
  hasMoreKb?: boolean;
  hasMoreDocs?: boolean;
}

export interface SnapshotOptions {
  entities?: unknown;
  kbAfter?: string | null;
  docsAfter?: string | null;
}

interface Packed {
  items: Record<string, unknown>[];
  next: string | null;
  hasMore: boolean;
  usedBytes: number;
}

function packPage<T extends { id: string }>(
  rows: T[],
  toItem: (row: T) => Record<string, unknown>,
  limit: number,
  cursor: string,
  remaining: number,
): Packed {
  if (rows.length === 0) return { items: [], next: null, hasMore: false, usedBytes: 0 };
  if (remaining <= 0) {
    // 前面的分区已吃满预算：本分区留到下一次请求（游标原地不动，hasMore 保持 true）
    return { items: [], next: cursor, hasMore: true, usedBytes: 0 };
  }
  const rawHasMore = rows.length > limit;
  const pageRows = rows.slice(0, limit);
  const items: Record<string, unknown>[] = [];
  let used = 0;
  let truncated = false;
  for (const row of pageRows) {
    const item = toItem(row);
    const size = jsonBytes(item) + 1;
    if (items.length > 0 && used + size > remaining) {
      truncated = true;
      break;
    }
    items.push(item);
    used += size;
  }
  const hasMore = rawHasMore || truncated;
  const lastIncluded = items.length > 0 ? pageRows[items.length - 1] : null;
  return { items, next: hasMore ? (lastIncluded ? lastIncluded.id : cursor) : null, hasMore, usedBytes: used };
}

export async function handleSnapshot(
  env: Env,
  after: string | null,
  requestedLimit: number,
  options: SnapshotOptions = {},
): Promise<SnapshotResponse> {
  const entities = normalizeEntities(options.entities);
  const want = (e: SyncEntityType): boolean => entities.includes(e);
  const limit = Math.max(1, Math.min(MAX_SNAPSHOT_PAGE, Number.isFinite(requestedLimit) ? Math.floor(requestedLimit) : MAX_SNAPSHOT_PAGE));
  const cursorRow = await env.DB.prepare('SELECT COALESCE(MAX(seq), 0) AS seq FROM changes').first<{ seq: number }>();
  const out: SnapshotResponse = {
    notes: [],
    setting: null,
    nextAfter: null,
    hasMore: false,
    snapshotCursor: cursorRow?.seq ?? 0,
    limits: { ...LIMITS },
  };
  let remaining = DOC_LIMITS.pullPageBytes;

  if (want('setting')) {
    const settingRow = await env.DB.prepare('SELECT * FROM settings WHERE id = 1').first<SettingRow>();
    if (settingRow) {
      out.setting = { value: JSON.parse(settingRow.value_json) as Record<string, unknown>, rev: settingRow.rev };
      remaining -= jsonBytes(out.setting) + 1;
    }
  }
  if (want('note')) {
    const from = after ?? '';
    const rows = await env.DB.prepare('SELECT * FROM notes WHERE id > ? ORDER BY id ASC LIMIT ?')
      .bind(from, limit + 1)
      .all<NoteRow>();
    const packed = packPage(rows.results, (r) => snapshotOf(r) as unknown as Record<string, unknown>, limit, from, remaining);
    out.notes = packed.items;
    out.nextAfter = packed.next;
    out.hasMore = packed.hasMore;
    remaining -= packed.usedBytes;
  }
  if (want('kb')) {
    const from = options.kbAfter ?? '';
    const rows = await env.DB.prepare('SELECT * FROM knowledge_bases WHERE id > ? ORDER BY id ASC LIMIT ?')
      .bind(from, limit + 1)
      .all<KbRow>();
    const packed = packPage(rows.results, (r) => kbSnapshotOf(r) as unknown as Record<string, unknown>, limit, from, remaining);
    out.knowledgeBases = packed.items;
    out.kbNextAfter = packed.next;
    out.hasMoreKb = packed.hasMore;
    remaining -= packed.usedBytes;
  }
  if (want('doc')) {
    const from = options.docsAfter ?? '';
    const rows = await env.DB.prepare('SELECT * FROM docs WHERE id > ? ORDER BY id ASC LIMIT ?')
      .bind(from, limit + 1)
      .all<DocRow>();
    const packed = packPage(rows.results, (r) => docSnapshotOf(r) as unknown as Record<string, unknown>, limit, from, remaining);
    out.docs = packed.items;
    out.docsNextAfter = packed.next;
    out.hasMoreDocs = packed.hasMore;
    remaining -= packed.usedBytes;
  }
  return out;
}
