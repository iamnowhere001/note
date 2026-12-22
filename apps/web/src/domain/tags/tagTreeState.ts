/** 侧栏标签树展开状态：手动覆盖优先于自动展开；激活链变化时重新展开；覆盖集合持久化到 localStorage。 */
import { tagAncestors } from '../notes/view.ts';

export type TagOverrides = ReadonlyMap<string, boolean>;

const STORAGE_KEY = 'note.tagTree.open.v1';
const ALL_OPEN_KEY = 'note.tagTree.allOpen.v1';
const PINNED_OPEN_KEY = 'note.tagTree.pinnedOpen.v1';
const MAX_ENTRIES = 500;

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function parseTagOverrides(raw: string | null): Map<string, boolean> {
  const out = new Map<string, boolean>();
  if (!raw) return out;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return out;
    for (const entry of parsed.slice(-MAX_ENTRIES)) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'boolean') {
        out.set(entry[0], entry[1]);
      }
    }
  } catch {
    // 损坏的本地记录按未保存处理
  }
  return out;
}

export function serializeTagOverrides(overrides: TagOverrides): string {
  return JSON.stringify([...overrides].slice(-MAX_ENTRIES));
}

export function loadTagOverrides(storage: StorageLike | null = defaultStorage()): Map<string, boolean> {
  if (!storage) return new Map();
  try {
    return parseTagOverrides(storage.getItem(STORAGE_KEY));
  } catch {
    return new Map();
  }
}

export function saveTagOverrides(overrides: TagOverrides, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, serializeTagOverrides(overrides));
  } catch {
    // 存储不可用（隐私模式/配额）时只影响记忆，不影响展开
  }
}

/** 侧栏「全部标签」分组默认展开；折叠状态持久化到 localStorage */
export function loadAllGroupOpen(storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return true;
  try {
    return storage.getItem(ALL_OPEN_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveAllGroupOpen(open: boolean, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(ALL_OPEN_KEY, open ? '1' : '0');
  } catch {
    // 存储不可用时只影响记忆，不影响折叠
  }
}

/** 侧栏「置顶标签」分组默认展开；折叠状态持久化到 localStorage */
export function loadPinnedGroupOpen(storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return true;
  try {
    return storage.getItem(PINNED_OPEN_KEY) !== '0';
  } catch {
    return true;
  }
}

export function savePinnedGroupOpen(open: boolean, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(PINNED_OPEN_KEY, open ? '1' : '0');
  } catch {
    // 存储不可用时只影响记忆，不影响折叠
  }
}

/** 自动展开集合：激活标签的祖先链（不含节点自身） */
export function autoOpenKeys(activeTag: string | null): Set<string> {
  const out = new Set<string>();
  if (activeTag) {
    const chain = tagAncestors(activeTag);
    for (let i = 0; i < chain.length - 1; i += 1) out.add(chain[i]!);
  }
  return out;
}

/** 是否展开：搜索时全展开；手动覆盖优先于自动展开与默认规则；顶层默认展开、深层默认折叠 */
export function isTagOpen(
  key: string,
  depth: number,
  opts: { filtering: boolean; overrides: TagOverrides; autoOpen: ReadonlySet<string> },
): boolean {
  if (opts.filtering) return true;
  const manual = opts.overrides.get(key);
  if (manual !== undefined) return manual;
  if (opts.autoOpen.has(key)) return true;
  return depth === 0;
}

/** 记录手动展开/折叠（不影响其它节点） */
export function setTagOpen(overrides: TagOverrides, key: string, open: boolean): Map<string, boolean> {
  const next = new Map(overrides);
  next.set(key, open);
  return next;
}

/** 激活标签变化时把它的祖先链重新展开，保证激活项可见（返回原引用表示无需更新） */
export function expandActiveChain(overrides: TagOverrides, activeTag: string | null): TagOverrides {
  if (!activeTag) return overrides;
  let next: Map<string, boolean> | null = null;
  const chain = tagAncestors(activeTag);
  for (let i = 0; i < chain.length - 1; i += 1) {
    const key = chain[i]!;
    if (overrides.get(key) === true) continue;
    next ??= new Map(overrides);
    next.set(key, true);
  }
  return next ?? overrides;
}
