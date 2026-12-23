import { describe, expect, it, vi } from 'vitest';
import {
  readAutoCheckUpdates,
  readAutoLoadImages,
  subscribeNetworkPrefs,
  writeAutoCheckUpdates,
  writeAutoLoadImages,
  type NetworkStorage,
} from './networkPrefs.ts';

function memStorage(initial: Record<string, string> = {}): NetworkStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const broken: NetworkStorage = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('denied');
  },
};

describe('网络与隐私开关：自动加载网络图片与自动检查更新', () => {
  it('两项默认开启；关闭写回 off、重新开启写回 on；坏值与存储异常回退开启', () => {
    const s = memStorage();
    expect(readAutoLoadImages(s)).toBe(true);
    expect(readAutoCheckUpdates(s)).toBe(true);

    writeAutoLoadImages(false, s);
    expect(s.data.get('note.network.autoImages')).toBe('off');
    expect(readAutoLoadImages(s)).toBe(false);
    writeAutoLoadImages(true, s);
    expect(s.data.get('note.network.autoImages')).toBe('on');
    expect(readAutoLoadImages(s)).toBe(true);

    writeAutoCheckUpdates(false, s);
    expect(s.data.get('note.network.autoUpdate')).toBe('off');
    expect(readAutoCheckUpdates(s)).toBe(false);

    // 两项互不影响
    expect(readAutoLoadImages(s)).toBe(true);
    writeAutoCheckUpdates(true, s);
    expect(readAutoCheckUpdates(s)).toBe(true);
  });

  it('坏值与存储异常一律按开启处理，写入异常不抛出', () => {
    expect(readAutoLoadImages(memStorage({ 'note.network.autoImages': 'whatever' }))).toBe(true);
    expect(readAutoCheckUpdates(memStorage({ 'note.network.autoUpdate': 'whatever' }))).toBe(true);
    expect(readAutoLoadImages(broken)).toBe(true);
    expect(readAutoCheckUpdates(broken)).toBe(true);
    expect(() => writeAutoLoadImages(false, broken)).not.toThrow();
    expect(() => writeAutoCheckUpdates(false, broken)).not.toThrow();
  });

  it('切换开关会通知订阅者；取消订阅后不再收到通知', () => {
    const s = memStorage();
    const listener = vi.fn();
    const off = subscribeNetworkPrefs(listener);
    writeAutoLoadImages(false, s);
    writeAutoCheckUpdates(false, s);
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    writeAutoLoadImages(true, s);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});