/** Android 手机壳本地偏好（M185-04）：触感反馈与首页回看入口，默认开启，存本地不随同步 */
import { defaultStorage } from '../common/storage.ts';

const HAPTICS_KEY = 'note.android.haptics';
const RECAP_KEY = 'note.android.recapChips';

interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const listeners = new Set<() => void>();

function readFlag(key: string, storage: Storage | null): boolean {
  try {
    return storage?.getItem(key) !== 'off';
  } catch {
    return true;
  }
}

function writeFlag(key: string, enabled: boolean, storage: Storage | null): void {
  try {
    storage?.setItem(key, enabled ? 'on' : 'off');
  } catch {
    // 存储不可用时仅本次会话生效
  }
  for (const listener of listeners) listener();
}

export function readHapticsEnabled(storage: Storage | null = defaultStorage()): boolean {
  return readFlag(HAPTICS_KEY, storage);
}

export function writeHapticsEnabled(enabled: boolean, storage: Storage | null = defaultStorage()): void {
  writeFlag(HAPTICS_KEY, enabled, storage);
}

export function readRecapChipsEnabled(storage: Storage | null = defaultStorage()): boolean {
  return readFlag(RECAP_KEY, storage);
}

export function writeRecapChipsEnabled(enabled: boolean, storage: Storage | null = defaultStorage()): void {
  writeFlag(RECAP_KEY, enabled, storage);
}

/** 订阅 Android 偏好变化（设置页开关后首页回看 chips / 触感即时生效） */
export function subscribeAndroidPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
