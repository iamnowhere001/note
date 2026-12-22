/** 本地智能开关（M7-01 / ADR-0015 / ADR-0027）：只存设备本地，默认开启；关掉后行为与没有这项功能一致 */
const RELATED_KEY = 'note.smart.related';
const WALK_GUIDE_KEY = 'note.smart.walkGuide';

export interface SmartStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): SmartStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function readOn(key: string, storage: SmartStorage | null): boolean {
  try {
    return storage?.getItem(key) !== 'off';
  } catch {
    return true;
  }
}

function writeFlag(key: string, enabled: boolean, storage: SmartStorage | null): void {
  try {
    storage?.setItem(key, enabled ? 'on' : 'off');
  } catch {
    // 存储不可用时保持默认
  }
  notify();
}

/** 卡片联想（想起另一张）开关：默认开启；只有明确存了 'off' 才关闭；存储异常回退开启 */
export function readRelatedEnabled(storage: SmartStorage | null = defaultStorage()): boolean {
  return readOn(RELATED_KEY, storage);
}

export function writeRelatedEnabled(enabled: boolean, storage: SmartStorage | null = defaultStorage()): void {
  writeFlag(RELATED_KEY, enabled, storage);
}

/** 漫步向导（沿途一问）开关：默认开启；关闭后漫步页不显示提示，也不读取任何批注缓存 */
export function readWalkGuideEnabled(storage: SmartStorage | null = defaultStorage()): boolean {
  return readOn(WALK_GUIDE_KEY, storage);
}

export function writeWalkGuideEnabled(enabled: boolean, storage: SmartStorage | null = defaultStorage()): void {
  writeFlag(WALK_GUIDE_KEY, enabled, storage);
}

/** 订阅智能开关变化（设置页切换后，已渲染的卡片与漫步页立即隐藏/显示入口） */
export function subscribeSmartPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}