/** 回看事件账本（ADR-0039 / R2）：只在本机记录「看」的动作，上限截断、可整体清空，不进入同步、不发网络请求。 */
import { dateKey } from '../notes/view.ts';
import { defaultStorage } from '../common/storage.ts';

export const RECALL_EVENTS_KEY = 'note.recall.events';
/** 账本上限：超出时丢最旧的，保证本机存储有界 */
export const MAX_RECALL_EVENTS = 2000;

export const RECALL_EVENT_TYPES = [
  'review_seen',
  'review_skip',
  'review_reply',
  'walk_done',
  'map_start_walk',
  'lesson_practice',
  /** 首页「桌边旧笺」：读一读 / 写一句（M173-05）；只用于旧笺自己的计数，不算回顾天数 */
  'desk_open',
  'desk_reply',
] as const;

export type RecallEventType = (typeof RECALL_EVENT_TYPES)[number];
export type RecallMetaValue = string | number | boolean;

export interface RecallEvent {
  type: RecallEventType;
  /** 本地日期 YYYY-MM-DD */
  date: string;
  /** 毫秒时间戳 */
  at: number;
  /** 事件相关的笔记（回顾、漫步起点、回应对象）；批次/练习类事件可缺省 */
  noteId?: string;
  meta?: Record<string, RecallMetaValue>;
}

export interface RecallStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface RecallCounts {
  reviewSeen: number;
  reviewSkip: number;
  reviewReply: number;
  walkDone: number;
  /** 所有 walk_done 事件 meta.steps 之和 */
  walkSteps: number;
  mapStartWalk: number;
  lessonPractice: number;
  /** 首页桌边旧笺：读一读次数 / 写一句次数（M173-05，不计入 activeDays） */
  deskOpen: number;
  deskReply: number;
  /** 至少有过一次 review_seen 的不同笔记数 */
  reviewedNotes: number;
  /** 发生过任意回看事件的本地日期数 */
  activeDays: number;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_META_KEYS = 8;
const MAX_META_TEXT = 80;

function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
}

function normalizeMeta(raw: unknown): Record<string, RecallMetaValue> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, RecallMetaValue> = {};
  let kept = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (kept >= MAX_META_KEYS) break;
    if (key.length === 0 || key.length > 32) continue;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) continue;
      out[key] = value;
    } else if (typeof value === 'boolean') {
      out[key] = value;
    } else if (typeof value === 'string') {
      out[key] = value.slice(0, MAX_META_TEXT);
    } else {
      continue;
    }
    kept += 1;
  }
  return kept > 0 ? out : undefined;
}

/** 校验并收敛一条事件；不合法（未知类型、非法日期、非有限时间）返回 null */
export function normalizeRecallEvent(raw: unknown): RecallEvent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!RECALL_EVENT_TYPES.includes(obj.type as RecallEventType)) return null;
  if (!isDateKey(obj.date)) return null;
  if (typeof obj.at !== 'number' || !Number.isFinite(obj.at) || obj.at < 0) return null;
  const noteId = typeof obj.noteId === 'string' && obj.noteId.length > 0 ? obj.noteId.slice(0, 128) : undefined;
  const meta = normalizeMeta(obj.meta);
  return {
    type: obj.type as RecallEventType,
    date: obj.date,
    at: Math.round(obj.at),
    ...(noteId ? { noteId } : {}),
    ...(meta ? { meta } : {}),
  };
}

export function readRecallEvents(storage: RecallStorage | null = defaultStorage()): RecallEvent[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(RECALL_EVENTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const events: RecallEvent[] = [];
    for (const item of parsed) {
      const event = normalizeRecallEvent(item);
      if (event) events.push(event);
    }
    return events.slice(-MAX_RECALL_EVENTS);
  } catch {
    return [];
  }
}

/** 追加一条事件并落盘；存储不可用或配额不足时静默忽略，不影响笔记数据 */
export function appendRecallEvent(event: RecallEvent, storage: RecallStorage | null = defaultStorage()): RecallEvent[] {
  const existing = readRecallEvents(storage);
  const clean = normalizeRecallEvent(event);
  if (!storage || !clean) return existing;
  const next = [...existing, clean].slice(-MAX_RECALL_EVENTS);
  try {
    storage.setItem(RECALL_EVENTS_KEY, JSON.stringify(next));
  } catch {
    // 配额不足或存储不可用时忽略：回看账本只服务于本机聚合，不影响笔记数据
  }
  return next;
}

export function clearRecallEvents(storage: RecallStorage | null = defaultStorage()): void {
  try {
    storage?.removeItem(RECALL_EVENTS_KEY);
  } catch {
    // ignore
  }
}

/** 按时间戳区间筛选事件（since 含、until 不含；缺省表示不设界） */
export function filterRecallEvents(events: readonly RecallEvent[], since?: number, until?: number): RecallEvent[] {
  return events.filter((e) => (since === undefined || e.at >= since) && (until === undefined || e.at < until));
}

export function countRecall(events: readonly RecallEvent[]): RecallCounts {
  const notes = new Set<string>();
  const days = new Set<string>();
  let reviewSeen = 0;
  let reviewSkip = 0;
  let reviewReply = 0;
  let walkDone = 0;
  let walkSteps = 0;
  let mapStartWalk = 0;
  let lessonPractice = 0;
  let deskOpen = 0;
  let deskReply = 0;
  for (const e of events) {
    // 首页旧笺事件不算回看「活跃日」：回顾天数 / 回看足迹只认回顾、漫步、练习等原有动作
    if (e.type !== 'desk_open' && e.type !== 'desk_reply') days.add(e.date);
    switch (e.type) {
      case 'review_seen':
        reviewSeen += 1;
        if (e.noteId) notes.add(e.noteId);
        break;
      case 'review_skip':
        reviewSkip += 1;
        break;
      case 'review_reply':
        reviewReply += 1;
        break;
      case 'walk_done': {
        walkDone += 1;
        const steps = e.meta?.steps;
        if (typeof steps === 'number' && Number.isFinite(steps) && steps > 0) walkSteps += steps;
        break;
      }
      case 'map_start_walk':
        mapStartWalk += 1;
        break;
      case 'lesson_practice':
        lessonPractice += 1;
        break;
      case 'desk_open':
        deskOpen += 1;
        break;
      case 'desk_reply':
        deskReply += 1;
        break;
    }
  }
  return {
    reviewSeen,
    reviewSkip,
    reviewReply,
    walkDone,
    walkSteps,
    mapStartWalk,
    lessonPractice,
    deskOpen,
    deskReply,
    reviewedNotes: notes.size,
    activeDays: days.size,
  };
}

/** 便捷构造：日期由 at 的本地时间推出，避免调用方各自格式化 */
export function makeRecallEvent(
  type: RecallEventType,
  at: number,
  extra: { noteId?: string; meta?: Record<string, RecallMetaValue> } = {},
): RecallEvent {
  const e: RecallEvent = { type, date: dateKey(at), at };
  if (extra.noteId) e.noteId = extra.noteId;
  if (extra.meta) e.meta = extra.meta;
  return e;
}
