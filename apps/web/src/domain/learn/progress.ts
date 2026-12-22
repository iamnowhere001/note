/** 学习进度（已读 / 已练）：设备本地持久化，不进入同步 settings、不写服务器（与回顾偏好同一原则）。 */

export type LearnFlagKind = 'read' | 'practiced';

export interface LearnProgress {
  read: string[];
  practiced: string[];
}

export interface LearnProgressStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const PROGRESS_KEY = 'note.learn.progress';

function defaultStorage(): LearnProgressStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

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

export function saveLearnProgress(progress: LearnProgress, storage: LearnProgressStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(normalizeLearnProgress(progress)));
  } catch {
    // 存储不可用时静默降级：本次会话仍可继续使用
  }
}

export function setLearnFlag(progress: LearnProgress, kind: LearnFlagKind, lessonId: string, on: boolean): LearnProgress {
  const current = progress[kind];
  const has = current.includes(lessonId);
  if (on === has) return progress;
  const next = on ? [...current, lessonId] : current.filter((id) => id !== lessonId);
  return { ...progress, [kind]: next };
}

export function toggleLearnFlag(progress: LearnProgress, kind: LearnFlagKind, lessonId: string): LearnProgress {
  return setLearnFlag(progress, kind, lessonId, !progress[kind].includes(lessonId));
}
