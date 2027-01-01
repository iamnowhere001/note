import { describe, expect, it, vi } from 'vitest';
import {
  readHapticsEnabled,
  readRecapChipsEnabled,
  subscribeAndroidPrefs,
  writeHapticsEnabled,
  writeRecapChipsEnabled,
} from './androidPrefs.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('Android 本地偏好（M185-04）', () => {
  it('触感与回看入口默认开启；写 off 后读取为 false 并通知订阅者', () => {
    const storage = memoryStorage();
    expect(readHapticsEnabled(storage)).toBe(true);
    expect(readRecapChipsEnabled(storage)).toBe(true);
    const listener = vi.fn();
    const off = subscribeAndroidPrefs(listener);
    writeHapticsEnabled(false, storage);
    writeRecapChipsEnabled(false, storage);
    expect(readHapticsEnabled(storage)).toBe(false);
    expect(readRecapChipsEnabled(storage)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    writeHapticsEnabled(true, storage);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(readHapticsEnabled(storage)).toBe(true);
  });

  it('存储不可用时读取回退开启、写入不抛错', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(readHapticsEnabled(broken)).toBe(true);
    expect(() => writeRecapChipsEnabled(false, broken)).not.toThrow();
  });
});
