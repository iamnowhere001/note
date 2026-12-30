/** 学习进度（已读 / 已练）：设备本地持久化，不进入同步 settings、不写服务器（与回顾偏好同一原则）。 */
import { defaultStorage } from '../common/storage.ts';

export type LearnFlagKind = 'read' | 'practiced';

export interface LearnProgress {
  read: string[];
  practiced: string[];
}

export interface LearnProgressStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const LEARN_PROGRESS_KEY = 'note.learn.progress';
const PROGRESS_KEY = LEARN_PROGRESS_KEY;
export const LEARN_DRAFT_PREFIX = 'note.learn.draft.';
const DRAFT_PREFIX = LEARN_DRAFT_PREFIX;

function cleanIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || item.length === 0 || item.length > 80 || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

export function normalizeLearnProgress(raw: unknown): LearnProgress {
  if (!raw || typeof raw !== 'object') return { read: [], practiced: [] };
  const obj = raw as Record<string, unknown>;
  return { read: cleanIds(obj.read), practiced: cleanIds(obj.practiced) };
}

export function readLearnProgress(storage: LearnProgressStorage | null = defaultStorage()): LearnProgress {
  if (!storage) return { read: [], practiced: [] };
  try {
    const raw = storage.getItem(PROGRESS_KEY);
    if (!raw) return { read: [], practiced: [] };
    return normalizeLearnProgress(JSON.parse(raw) as unknown);
  } catch {
    return { read: [], practiced: [] };
  }
}

export function saveLearnProgress(
  progress: LearnProgress,
  storage: LearnProgressStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(normalizeLearnProgress(progress)));
  } catch {
    // 存储不可用时静默降级：本次会话仍可继续使用
  }
}

export function setLearnFlag(
  progress: LearnProgress,
  kind: LearnFlagKind,
  lessonId: string,
  on: boolean,
): LearnProgress {
  const current = progress[kind];
  const has = current.includes(lessonId);
  if (on === has) return progress;
  const next = on ? [...current, lessonId] : current.filter((id) => id !== lessonId);
  return { ...progress, [kind]: next };
}

export function toggleLearnFlag(progress: LearnProgress, kind: LearnFlagKind, lessonId: string): LearnProgress {
  return setLearnFlag(progress, kind, lessonId, !progress[kind].includes(lessonId));
}

/** 讲义页「写一张笔记」草稿：按讲次暂存本机，离开或刷新后回来还在；记下后清空 */
export function readLessonDraft(lessonId: string, storage: LearnProgressStorage | null = defaultStorage()): string {
  if (!storage) return '';
  try {
    return storage.getItem(DRAFT_PREFIX + lessonId) ?? '';
  } catch {
    return '';
  }
}

export function saveLessonDraft(
  lessonId: string,
  text: string,
  storage: LearnProgressStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    if (text.length === 0) storage.removeItem(DRAFT_PREFIX + lessonId);
    else storage.setItem(DRAFT_PREFIX + lessonId, text);
  } catch {
    // 忽略持久化失败：当前会话仍可编辑
  }
}
