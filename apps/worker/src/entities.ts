/** 能力协商（M66-02 / ADR-0050）：body/query 的 entities 归一化；缺省等价 ['note','setting'] */
import { DEFAULT_SYNC_ENTITIES, SYNC_ENTITY_TYPES, type SyncEntityType } from '@note/core';

const KNOWN = new Set<string>(SYNC_ENTITY_TYPES);

export function normalizeEntities(input: unknown): SyncEntityType[] {
  let raw: unknown[] = [];
  if (Array.isArray(input)) raw = input;
  else if (typeof input === 'string') raw = input.split(',');
  if (raw.length === 0) return [...DEFAULT_SYNC_ENTITIES];
  const out: SyncEntityType[] = [];
  for (const v of raw) {
    const name = typeof v === 'string' ? v.trim() : '';
    if (KNOWN.has(name) && !out.includes(name as SyncEntityType)) out.push(name as SyncEntityType);
  }
  return out;
}
