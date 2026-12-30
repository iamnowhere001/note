/**
 * 本机进度打包（M172-02 / ADR-0064）：学习（已读/已练/讲义草稿）、回顾已看日期、问句台账、回看事件与漫步留痕。
 * 随导出备份写入 progress.json，可覆盖/合并恢复；不进入同步协议、服务端与 D1。
 */
import { defaultStorage } from '../common/storage.ts';
import {
  LEARN_DRAFT_PREFIX,
  LEARN_PROGRESS_KEY,
  normalizeLearnProgress,
  readLearnProgress,
  type LearnProgress,
} from '../learn/progress.ts';
import { MAX_SEEN_NOTES, REVIEW_SEEN_KEY, normalizeReviewedDates, readReviewedDates } from '../review/reviewPrefs.ts';
import {
  QUESTIONS_KEY,
  QUESTION_LIMIT,
  mergeQuestions,
  normalizeQuestion,
  readQuestions,
  writeQuestions,
  type RecallQuestion,
} from '../recall/questions.ts';
import {
  MAX_RECALL_EVENTS,
  RECALL_EVENTS_KEY,
  normalizeRecallEvent,
  readRecallEvents,
  type RecallEvent,
} from '../recall/events.ts';
import {
  WALK_TRAIL_LIMIT,
  WALK_TRAILS_KEY,
  normalizeWalkTrail,
  readWalkTrails,
  type WalkTrailRecord,
} from '../walk/trails.ts';

export const PROGRESS_FILE = 'progress.json';
export const PROGRESS_SCHEMA_VERSION = 1;
export const PROGRESS_APP = 'note';
/** 备份里最多接受的讲义草稿份数（超出截断，防止异常包撑大内存） */
const MAX_DRAFTS = 200;

export interface ProgressStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length?: number;
  key?(index: number): string | null;
}

export interface ProgressBundle {
  app: typeof PROGRESS_APP;
  schemaVersion: number;
  exportedAt: string;
  learnProgress: LearnProgress;
  /** 键为完整 localStorage key（note.learn.draft.<lessonId>） */
  learnDrafts: Record<string, string>;
  reviewSeen: Record<string, string[]>;
  recallQuestions: RecallQuestion[];
  recallEvents: RecallEvent[];
  walkTrails: WalkTrailRecord[];
}

function draftKeys(storage: ProgressStorage): string[] {
  const out: string[] = [];
  if (typeof storage.length !== 'number' || typeof storage.key !== 'function') return out;
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(LEARN_DRAFT_PREFIX) && key.length > LEARN_DRAFT_PREFIX.length) out.push(key);
    }
  } catch {
    return [];
  }
  return out.sort().slice(0, MAX_DRAFTS);
}

function readDrafts(storage: ProgressStorage): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of draftKeys(storage)) {
    try {
      const value = storage.getItem(key);
      if (typeof value === 'string' && value.length > 0) out[key] = value;
    } catch {
      // 单份草稿读失败不影响其余进度
    }
  }
  return out;
}

function normalizeDrafts(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  let kept = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (kept >= MAX_DRAFTS) break;
    if (!key.startsWith(LEARN_DRAFT_PREFIX) || key.length <= LEARN_DRAFT_PREFIX.length) continue;
    if (typeof value !== 'string' || value.length === 0) continue;
    out[key] = value;
    kept += 1;
  }
  return out;
}

function normalizeQuestions(raw: unknown): RecallQuestion[] {
  if (!Array.isArray(raw)) return [];
  const out: RecallQuestion[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const q = normalizeQuestion(item);
    if (!q || seen.has(q.id)) continue;
    seen.add(q.id);
    out.push(q);
  }
  return out.sort((a, b) => b.createdAt - a.createdAt).slice(0, QUESTION_LIMIT);
}

function normalizeEvents(raw: unknown): RecallEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: RecallEvent[] = [];
  for (const item of raw) {
    const ev = normalizeRecallEvent(item);
    if (ev) out.push(ev);
  }
  return out.slice(-MAX_RECALL_EVENTS);
}

function normalizeTrails(raw: unknown): WalkTrailRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: WalkTrailRecord[] = [];
  for (const item of raw) {
    const trail = normalizeWalkTrail(item);
    if (trail && !out.some((x) => x.endedAt === trail.endedAt && x.noteIds[0] === trail.noteIds[0])) out.push(trail);
  }
  return out.sort((a, b) => b.endedAt - a.endedAt).slice(0, WALK_TRAIL_LIMIT);
}

/** 校验 progress.json：任何字段不合法时按空值降级；整体不是对象或版本不认识则返回 null */
export function parseProgressBundle(raw: unknown): ProgressBundle | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.app !== PROGRESS_APP) return null;
  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) return null;
  return {
    app: PROGRESS_APP,
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : '',
    learnProgress: normalizeLearnProgress(obj.learnProgress),
    learnDrafts: normalizeDrafts(obj.learnDrafts),
    reviewSeen: normalizeReviewedDates(obj.reviewSeen),
    recallQuestions: normalizeQuestions(obj.recallQuestions),
    recallEvents: normalizeEvents(obj.recallEvents),
    walkTrails: normalizeTrails(obj.walkTrails),
  };
}

export function parseProgressJson(text: string): ProgressBundle | null {
  try {
    return parseProgressBundle(JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) as unknown);
  } catch {
    return null;
  }
}

export function collectProgressBundle(
  storage: ProgressStorage | null = defaultStorage(),
  exportedAt = new Date().toISOString(),
): ProgressBundle {
  if (!storage) {
    return {
      app: PROGRESS_APP,
      schemaVersion: PROGRESS_SCHEMA_VERSION,
      exportedAt,
      learnProgress: { read: [], practiced: [] },
      learnDrafts: {},
      reviewSeen: {},
      recallQuestions: [],
      recallEvents: [],
      walkTrails: [],
    };
  }
  return {
    app: PROGRESS_APP,
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    exportedAt,
    learnProgress: readLearnProgress(storage),
    learnDrafts: readDrafts(storage),
    reviewSeen: readReviewedDates(storage),
    recallQuestions: readQuestions(storage),
    recallEvents: readRecallEvents(storage),
    walkTrails: readWalkTrails(storage),
  };
}

/** 备份预览里的一项总数：学习标记 + 讲义草稿 + 已回顾卡片 + 问句 + 回看事件 + 漫步留痕 */
export function progressItemCount(bundle: ProgressBundle): number {
  return (
    bundle.learnProgress.read.length +
    bundle.learnProgress.practiced.length +
    Object.keys(bundle.learnDrafts).length +
    Object.keys(bundle.reviewSeen).length +
    bundle.recallQuestions.length +
    bundle.recallEvents.length +
    bundle.walkTrails.length
  );
}

function unionStrings(a: readonly string[], b: readonly string[]): string[] {
  return [...new Set([...a, ...b])];
}

function mergeSeen(existing: Record<string, string[]>, incoming: Record<string, string[]>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const keys = Object.keys(existing);
  const rest = Object.keys(incoming).filter((k) => !(k in existing));
  for (const id of [...keys, ...rest].slice(0, MAX_SEEN_NOTES)) {
    const merged = unionStrings(existing[id] ?? [], incoming[id] ?? [])
      .sort()
      .slice(-8);
    if (merged.length > 0) out[id] = merged;
  }
  return out;
}

function mergeEvents(existing: readonly RecallEvent[], incoming: readonly RecallEvent[]): RecallEvent[] {
  const byKey = new Map<string, RecallEvent>();
  for (const ev of [...existing, ...incoming]) {
    const key = `${ev.type}|${ev.date}|${ev.at}|${ev.noteId ?? ''}|${JSON.stringify(ev.meta ?? {})}`;
    if (!byKey.has(key)) byKey.set(key, ev);
  }
  return [...byKey.values()].sort((a, b) => a.at - b.at).slice(-MAX_RECALL_EVENTS);
}

function mergeTrails(existing: readonly WalkTrailRecord[], incoming: readonly WalkTrailRecord[]): WalkTrailRecord[] {
  const out: WalkTrailRecord[] = [];
  for (const trail of [...existing, ...incoming]) {
    if (out.some((x) => x.endedAt === trail.endedAt && x.noteIds[0] === trail.noteIds[0])) continue;
    out.push(trail);
  }
  return out.sort((a, b) => b.endedAt - a.endedAt).slice(0, WALK_TRAIL_LIMIT);
}

function writeSeen(map: Record<string, string[]>, storage: ProgressStorage): void {
  try {
    if (Object.keys(map).length === 0) storage.removeItem(REVIEW_SEEN_KEY);
    else storage.setItem(REVIEW_SEEN_KEY, JSON.stringify(map));
  } catch {
    // 存储不可用时静默忽略
  }
}

function writeEvents(events: readonly RecallEvent[], storage: ProgressStorage): void {
  try {
    if (events.length === 0) storage.removeItem(RECALL_EVENTS_KEY);
    else storage.setItem(RECALL_EVENTS_KEY, JSON.stringify(events.slice(-MAX_RECALL_EVENTS)));
  } catch {
    // 忽略
  }
}

function writeTrails(trails: readonly WalkTrailRecord[], storage: ProgressStorage): void {
  try {
    if (trails.length === 0) storage.removeItem(WALK_TRAILS_KEY);
    else storage.setItem(WALK_TRAILS_KEY, JSON.stringify(trails.slice(0, WALK_TRAIL_LIMIT)));
  } catch {
    // 忽略
  }
}

function clearProgress(storage: ProgressStorage): void {
  for (const key of draftKeys(storage)) {
    try {
      storage.removeItem(key);
    } catch {
      // 忽略
    }
  }
  for (const key of [LEARN_PROGRESS_KEY, REVIEW_SEEN_KEY, QUESTIONS_KEY, RECALL_EVENTS_KEY, WALK_TRAILS_KEY]) {
    try {
      storage.removeItem(key);
    } catch {
      // 忽略
    }
  }
}

/**
 * 恢复本机进度。replace：以包内进度整体替换这些键；merge：并集，已有优先（已看日期合并、问句保留已有回答）。
 * 只动本机进度相关的 6 类键，不触碰审查偏好、提醒盐值、AI 缓存、密钥与同步设置。
 */
export function applyProgressBundle(
  bundle: ProgressBundle,
  mode: 'replace' | 'merge',
  storage: ProgressStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  if (mode === 'replace') {
    clearProgress(storage);
    try {
      storage.setItem(LEARN_PROGRESS_KEY, JSON.stringify(normalizeLearnProgress(bundle.learnProgress)));
    } catch {
      // 忽略
    }
    for (const [key, value] of Object.entries(bundle.learnDrafts)) {
      try {
        storage.setItem(key, value);
      } catch {
        // 忽略
      }
    }
    writeSeen(bundle.reviewSeen, storage);
    writeQuestions(bundle.recallQuestions, storage);
    writeEvents(bundle.recallEvents, storage);
    writeTrails(bundle.walkTrails, storage);
    return;
  }
  const current = collectProgressBundle(storage);
  const learnProgress: LearnProgress = {
    read: unionStrings(current.learnProgress.read, bundle.learnProgress.read),
    practiced: unionStrings(current.learnProgress.practiced, bundle.learnProgress.practiced),
  };
  try {
    storage.setItem(LEARN_PROGRESS_KEY, JSON.stringify(learnProgress));
  } catch {
    // 忽略
  }
  for (const [key, value] of Object.entries(bundle.learnDrafts)) {
    if (current.learnDrafts[key] !== undefined) continue;
    try {
      storage.setItem(key, value);
    } catch {
      // 忽略
    }
  }
  const existingQuestions = readQuestions(storage);
  writeQuestions(mergeQuestions(existingQuestions, bundle.recallQuestions), storage);
  writeSeen(mergeSeen(current.reviewSeen, bundle.reviewSeen), storage);
  writeEvents(mergeEvents(current.recallEvents, bundle.recallEvents), storage);
  writeTrails(mergeTrails(current.walkTrails, bundle.walkTrails), storage);
}
