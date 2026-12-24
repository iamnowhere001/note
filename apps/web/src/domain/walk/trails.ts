/** 漫步留痕：最近 10 程存在本机，关掉标签页再回来仍可回看（R6，纯函数 + 本机存储）。 */
import { driftStep, startStep, type WalkStep } from './walk.ts';
export const WALK_TRAILS_KEY = 'note.walk.trails';
export const WALK_TRAIL_LIMIT = 10;
const STEP_MAX = 60;
const TAG_MAX = 16;
const ID_MAX = 128;

export interface WalkStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface WalkTrailRecord {
  endedAt: number;
  mode: string;
  /** 步数（边数） */
  steps: number;
  /** 途经笔记 id（按走过顺序） */
  noteIds: string[];
  /** 途经标签名（去重，≤16 个） */
  tags: string[];
}

function local(): WalkStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function cleanIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || item.length === 0 || item.length > ID_MAX) continue;
    out.push(item);
    if (out.length >= STEP_MAX) break;
  }
  return out;
}

function cleanTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || item.length === 0 || item.length > TAG_MAX || out.includes(item)) continue;
    out.push(item);
    if (out.length >= TAG_MAX) break;
  }
  return out;
}

/** 校验并归一一条留痕；非法返回 null */
export function normalizeWalkTrail(raw: unknown): WalkTrailRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const src = raw as Record<string, unknown>;
  const endedAt = typeof src.endedAt === 'number' && Number.isFinite(src.endedAt) && src.endedAt > 0 ? src.endedAt : null;
  const mode = typeof src.mode === 'string' && src.mode.length > 0 && src.mode.length <= 24 ? src.mode : null;
  const noteIds = cleanIds(src.noteIds);
  if (endedAt === null || mode === null || noteIds.length < 2) return null;
  const steps = typeof src.steps === 'number' && Number.isInteger(src.steps) && src.steps > 0 ? src.steps : noteIds.length - 1;
  return { endedAt, mode, steps, noteIds, tags: cleanTags(src.tags) };
}

export function readWalkTrails(storage: WalkStorage | null = local()): WalkTrailRecord[] {
  const raw = storage?.getItem(WALK_TRAILS_KEY) ?? null;
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: WalkTrailRecord[] = [];
    for (const item of parsed) {
      const rec = normalizeWalkTrail(item);
      if (rec && !out.some((x) => x.endedAt === rec.endedAt && x.noteIds[0] === rec.noteIds[0])) out.push(rec);
      if (out.length >= WALK_TRAIL_LIMIT) break;
    }
    return out.sort((a, b) => b.endedAt - a.endedAt);
  } catch {
    return [];
  }
}

/** 追加一程留痕：最新在前、最多保留 WALK_TRAIL_LIMIT 条，返回写入后的列表 */
export function recordWalkTrail(
  input: Omit<WalkTrailRecord, 'tags'> & { tags?: readonly string[] },
  storage: WalkStorage | null = local(),
): WalkTrailRecord[] {
  const rec = normalizeWalkTrail({ ...input, tags: input.tags ?? [] });
  if (!rec) return readWalkTrails(storage);
  const next = [rec, ...readWalkTrails(storage).filter((x) => x.endedAt !== rec.endedAt)].slice(0, WALK_TRAIL_LIMIT);
  try {
    storage?.setItem(WALK_TRAILS_KEY, JSON.stringify(next));
  } catch {
    // 存储不可用时保持内存结果
  }
  return next;
}
/** 把一条留痕还原成可继续走的足迹：起点 + 随缘步；笔记已不在池中的跳过后仍至少两张才返回，否则返回空数组 */
export function trailFromRecord(record: WalkTrailRecord, pool: { has(id: string): boolean }): WalkStep[] {
  const ids = record.noteIds.filter((id) => pool.has(id));
  if (ids.length < 2) return [];
  return ids.map((id, index) => (index === 0 ? startStep(id) : driftStep(id)));
}
