/** 思维工具目录折叠状态：与学习进度一样只存本机 localStorage，不同步。 */
export interface ToolsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const COLLAPSED_KEY = 'note.tools.collapsed.v1';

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

export function readToolsCollapsed(storage: ToolsStorage | null = defaultStorage()): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(COLLAPSED_KEY);
    return raw ? normalizeToolsCollapsed(JSON.parse(raw) as unknown) : [];
  } catch {
    return [];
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