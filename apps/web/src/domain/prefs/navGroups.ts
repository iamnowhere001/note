/** 侧栏一级导航四组（ADR-0065）：分组顺序、当前页归属组与折叠偏好（只存本机 localStorage，不进同步与备份） */
import { defaultStorage } from '../common/storage.ts';

export type NavGroupId = 'record' | 'recall' | 'write' | 'think';

/** 侧栏自上而下的分组顺序：记录 → 回看 → 书写 → 思考 */
export const NAV_GROUP_IDS: readonly NavGroupId[] = ['record', 'recall', 'write', 'think'];

export type NavGroupsOpen = Record<NavGroupId, boolean>;

export interface NavGroupsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const NAV_GROUPS_KEY = 'note.sidebar.groups.v1';

/** 回看台的五个时间尺度（各自已有路由，ADR-0065） */
export const RECALL_NAV_KEYS = ['review', 'weekly', 'random', 'map', 'stats'] as const;
export type RecallNavKey = (typeof RECALL_NAV_KEYS)[number];

/** 四组默认全部展开 */
export function defaultNavGroups(): NavGroupsOpen {
  return { record: true, recall: true, write: true, think: true };
}

export function isRecallView(view: string): view is RecallNavKey {
  return (RECALL_NAV_KEYS as readonly string[]).includes(view);
}

/** 当前路由键归属的一级组；四组之外的页面（回收站之外的设置 / 冲突 / 时间胶囊 / 那年今日）返回 null */
export function navGroupOf(view: string): NavGroupId | null {
  if (view === 'all' || view === 'tag' || view === 'topic' || view === 'trash') return 'record';
  if (isRecallView(view)) return 'recall';
  if (view === 'docs') return 'write';
  if (view === 'learn') return 'think';
  return null;
}

/** 解析已存的折叠状态：缺省或非布尔值按展开处理；损坏 JSON 退回全展开 */
export function parseNavGroups(raw: string | null): NavGroupsOpen {
  const open = defaultNavGroups();
  if (!raw) return open;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return open;
    for (const id of NAV_GROUP_IDS) {
      const value = (parsed as Record<string, unknown>)[id];
      if (typeof value === 'boolean') open[id] = value;
    }
    return open;
  } catch {
    return open;
  }
}

export function loadNavGroups(storage: NavGroupsStorage | null = defaultStorage()): NavGroupsOpen {
  if (!storage) return defaultNavGroups();
  try {
    return parseNavGroups(storage.getItem(NAV_GROUPS_KEY));
  } catch {
    return defaultNavGroups();
  }
}

export function saveNavGroups(open: NavGroupsOpen, storage: NavGroupsStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(NAV_GROUPS_KEY, JSON.stringify(open));
  } catch {
    // 存储不可用（隐私模式 / 配额）时只影响记忆，不影响展开
  }
}

export function toggleNavGroup(open: NavGroupsOpen, id: NavGroupId): NavGroupsOpen {
  return { ...open, [id]: !open[id] };
}
