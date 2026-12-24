/**
 * 随机漫步的本机会话与偏好（M41-01 / ADR-0027）。
 * 足迹存 sessionStorage（本窗口内刷新/切页返回可续走）；步法偏好与最近 20 条存 localStorage；全部可安全回落。
 */
import { startStep, type WalkMode, type WalkStep, type WalkVia } from './walk.ts';

export const WALK_SESSION_KEY = 'note.walk.session';
export const WALK_MODE_KEY = 'note.walk.mode';
export const WALK_RECENT_KEY = 'note.random.recent';
export const WALK_RECENT_LIMIT = 20;
const TRAIL_LIMIT = 200;
const EDGE_LIMIT = 400;
const LIST_LIMIT = 6;

export interface WalkStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface WalkSessionState {
  mode: WalkMode;
  scopeTag: string | null;
  trail: WalkStep[];
  usedEdges: string[];
}

function defaultStorage(kind: 'local' | 'session'): WalkStorage | null {
  try {
    if (typeof window === 'undefined') return null;
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function parseWalkMode(raw: string | null): WalkMode {
  return raw === 'drift' ? 'drift' : 'trace';
}

/** 步法偏好（localStorage，默认循迹；坏值/异常回落循迹） */
export function readWalkMode(storage: WalkStorage | null = defaultStorage('local')): WalkMode {
  try {
    return parseWalkMode(storage?.getItem(WALK_MODE_KEY) ?? null);
  } catch {
    return 'trace';
  }
}

export function writeWalkMode(mode: WalkMode, storage: WalkStorage | null = defaultStorage('local')): void {
  try {
    storage?.setItem(WALK_MODE_KEY, mode);
  } catch {
    // 存储不可用时保持默认
  }
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function parseStep(value: unknown): WalkStep | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  const noteId = raw.noteId;
  if (typeof noteId !== 'string' || noteId.length === 0) return null;
  const via = raw.via;
  if (via !== 'start' && via !== 'drift' && via !== 'trace') return null;
  const fromId = raw.fromId;
  if (fromId !== null && typeof fromId !== 'string') return null;
  const score = raw.score;
  if (score !== null && (typeof score !== 'number' || !Number.isFinite(score))) return null;
  const sharedTags = raw.sharedTags;
  const clues = raw.clues;
  if (!isStringList(sharedTags) || !isStringList(clues)) return null;
  if (via === 'trace' && (typeof fromId !== 'string' || score === null)) return null;
  return {
    noteId,
    via: via as WalkVia,
    fromId: via === 'trace' ? fromId : null,
    score: via === 'trace' ? score : null,
    sharedTags: sharedTags.slice(0, LIST_LIMIT),
    clues: clues.slice(0, LIST_LIMIT),
  };
}

/** 校验并解析会话 JSON；任何非法结构返回 null（安全回到封面） */
export function parseWalkSession(raw: string | null): WalkSessionState | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.trail)) return null;
  const trail: WalkStep[] = [];
  for (const item of obj.trail.slice(0, TRAIL_LIMIT)) {
    const step = parseStep(item);
    if (!step) return null;
    trail.push(step);
  }
  const edgesRaw = obj.usedEdges;
  if (edgesRaw !== undefined && !isStringList(edgesRaw)) return null;
  const usedEdges = (edgesRaw ?? []).filter((edge) => /^[^>]+>[^>]+$/.test(edge)).slice(-EDGE_LIMIT);
  const scopeTag = typeof obj.scopeTag === 'string' && obj.scopeTag.trim().length > 0 ? obj.scopeTag.trim() : null;
  return { mode: parseWalkMode(typeof obj.mode === 'string' ? obj.mode : null), scopeTag, trail, usedEdges };
}

export function readWalkSession(storage: WalkStorage | null = defaultStorage('session')): WalkSessionState | null {
  try {
    return parseWalkSession(storage?.getItem(WALK_SESSION_KEY) ?? null);
  } catch {
    return null;
  }
}

export function writeWalkSession(state: WalkSessionState, storage: WalkStorage | null = defaultStorage('session')): void {
  try {
    const payload: WalkSessionState = {
      mode: state.mode,
      scopeTag: state.scopeTag,
      trail: state.trail.slice(-TRAIL_LIMIT),
      usedEdges: state.usedEdges.slice(-EDGE_LIMIT),
    };
    storage?.setItem(WALK_SESSION_KEY, JSON.stringify(payload));
  } catch {
    // 忽略持久化失败
  }
}

export function clearWalkSession(storage: WalkStorage | null = defaultStorage('session')): void {
  try {
    storage?.removeItem(WALK_SESSION_KEY);
  } catch {
    // 忽略
  }
}

/** 最近展示过的 20 条 ID（跨会话保留，避免短期重复；沿用原键名兼容旧数据） */
export function loadRecentWalk(storage: WalkStorage | null = defaultStorage('local')): string[] {
  try {
    const raw = storage?.getItem(WALK_RECENT_KEY) ?? null;
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string').slice(-WALK_RECENT_LIMIT);
  } catch {
    return [];
  }
}

export function saveRecentWalk(ids: readonly string[], storage: WalkStorage | null = defaultStorage('local')): void {
  try {
    storage?.setItem(WALK_RECENT_KEY, JSON.stringify(ids.slice(-WALK_RECENT_LIMIT)));
  } catch {
    // 忽略持久化失败
  }
}

export function pushRecentId(ids: readonly string[], id: string): string[] {
  return [...ids.filter((x) => x !== id), id].slice(-WALK_RECENT_LIMIT);
}
/** 从指定笔记开始一程循迹漫步（认知地图「从这里开始漫步」入口）：只写本窗口会话，不丢其它偏好 */
export function startWalkFromNote(noteId: string, storage: WalkStorage | null = defaultStorage('session')): void {
  writeWalkSession({ mode: 'trace', scopeTag: null, trail: [startStep(noteId)], usedEdges: [] }, storage);
}
