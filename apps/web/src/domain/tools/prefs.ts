/** 思维工具首页偏好（折叠状态 / 视图模式）：只存本机 localStorage，不同步。 */
export interface ToolsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type ToolsViewMode = 'grid' | 'list';

const COLLAPSED_KEY = 'note.tools.collapsed.v1';
const VIEW_KEY = 'note.tools.view.v1';

function defaultStorage(): ToolsStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function normalizeToolsCollapsed(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || item.length === 0 || item.length > 60 || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

/** 未设置或存储异常返回 null：首页据此回到默认「全部板块收起」 */
export function readToolsCollapsed(storage: ToolsStorage | null = defaultStorage()): string[] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(COLLAPSED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? normalizeToolsCollapsed(parsed) : null;
  } catch {
    return null;
  }
}

export function writeToolsCollapsed(ids: readonly string[], storage: ToolsStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(COLLAPSED_KEY, JSON.stringify(normalizeToolsCollapsed([...ids])));
  } catch {
    // 存储不可用时静默降级：折叠状态只在本次会话生效
  }
}

export function readToolsViewMode(storage: ToolsStorage | null = defaultStorage()): ToolsViewMode {
  if (!storage) return 'grid';
  try {
    return storage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

export function writeToolsViewMode(mode: ToolsViewMode, storage: ToolsStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(VIEW_KEY, mode === 'list' ? 'list' : 'grid');
  } catch {
    // 存储不可用时静默降级：视图模式只在本次会话生效
  }
}
