/** 本地智能开关（M7-01 / ADR-0015）：只存设备本地，默认开启；关掉后行为与 M6 完全一致 */
const RELATED_KEY = 'note.smart.related';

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

/** 卡片联想（想起另一张）开关：默认开启；只有明确存了 'off' 才关闭；存储异常回退开启 */
export function readRelatedEnabled(storage: SmartStorage | null = defaultStorage()): boolean {
  try {
    return storage?.getItem(RELATED_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function writeRelatedEnabled(enabled: boolean, storage: SmartStorage | null = defaultStorage()): void {
  try {
    storage?.setItem(RELATED_KEY, enabled ? 'on' : 'off');
  } catch {
    // 存储不可用时保持默认
  }
  for (const listener of listeners) listener();
}

/** 订阅智能开关变化（设置页切换后，已渲染的卡片立即隐藏/显示入口） */
export function subscribeSmartPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
