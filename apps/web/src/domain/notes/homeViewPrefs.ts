/** 全部笔记视图偏好（排序方式）：设备本地记忆，纯逻辑可单测。 */
import { normalizeTagViewPrefs, type TagSort } from '../tags/tagView.ts';
import { createLocalJsonPref, defaultPrefStorage, type PrefStorage } from '../prefs/localPref.ts';

export type HomeSort = TagSort;

export interface HomeViewPrefs {
  sort: HomeSort;
}

export const HOME_VIEW_PREFS_KEY = 'note.homeView.prefs';

export function normalizeHomeViewPrefs(raw: unknown): HomeViewPrefs {
  return { sort: normalizeTagViewPrefs(raw).sort };
}

const homeViewPref = createLocalJsonPref<HomeViewPrefs>(HOME_VIEW_PREFS_KEY, normalizeHomeViewPrefs, () =>
  normalizeHomeViewPrefs(null),
);

export function readHomeViewPrefs(storage: PrefStorage | null = defaultPrefStorage()): HomeViewPrefs {
  return homeViewPref.read(storage);
}

export function writeHomeViewPrefs(prefs: HomeViewPrefs, storage: PrefStorage | null = defaultPrefStorage()): void {
  homeViewPref.write(prefs, storage);
}