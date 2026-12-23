/** 全部笔记视图偏好（排序方式）：设备本地记忆，纯逻辑可单测。 */
import { normalizeTagViewPrefs, type TagSort } from '../tags/tagView.ts';

export type HomeSort = TagSort;

export interface HomeViewPrefs {
  sort: HomeSort;
}

export const HOME_VIEW_PREFS_KEY = 'note.homeView.prefs';

interface PrefsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): PrefsStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function normalizeHomeViewPrefs(raw: unknown): HomeViewPrefs {
  return { sort: normalizeTagViewPrefs(raw).sort };
}

export function readHomeViewPrefs(storage: PrefsStorage | null = defaultStorage()): HomeViewPrefs {
  if (!storage) return { sort: 'created-desc' };
  try {
    const raw = storage.getItem(HOME_VIEW_PREFS_KEY);
    return normalizeHomeViewPrefs(raw ? JSON.parse(raw) : null);
  } catch {
    return { sort: 'created-desc' };
  }
}

export function writeHomeViewPrefs(prefs: HomeViewPrefs, storage: PrefsStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(HOME_VIEW_PREFS_KEY, JSON.stringify(normalizeHomeViewPrefs(prefs)));
  } catch {
    // 配额不足时忽略偏好持久化
  }
}