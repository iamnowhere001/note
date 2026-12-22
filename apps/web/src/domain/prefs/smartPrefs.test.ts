import { describe, expect, it, vi } from 'vitest';
import {
  readRelatedEnabled,
  readWalkGuideEnabled,
  subscribeSmartPrefs,
  writeRelatedEnabled,
  writeWalkGuideEnabled,
  type SmartStorage,
} from './smartPrefs.ts';

function memStorage(initial: Record<string, string> = {}): SmartStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('本地智能开关：卡片联想（M7-01）', () => {
  it('默认开启；关闭后写回可读；坏值/存储异常回退开启', () => {
    const s = memStorage();
    expect(readRelatedEnabled(s)).toBe(true);
    writeRelatedEnabled(false, s);
    expect(s.data.get('note.smart.related')).toBe('off');
    expect(readRelatedEnabled(s)).toBe(false);
    writeRelatedEnabled(true, s);
    expect(readRelatedEnabled(s)).toBe(true);
    expect(readRelatedEnabled(memStorage({ 'note.smart.related': 'whatever' }))).toBe(true);
    const broken: SmartStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(readRelatedEnabled(broken)).toBe(true);
    expect(() => writeRelatedEnabled(false, broken)).not.toThrow();
  });

  it('漫步向导开关默认开启；关闭写回 note.smart.walkGuide，坏值与异常回退开启，切换同样通知订阅者', () => {
    const s = memStorage();
    expect(readWalkGuideEnabled(s)).toBe(true);
    writeWalkGuideEnabled(false, s);
    expect(s.data.get('note.smart.walkGuide')).toBe('off');
    expect(readWalkGuideEnabled(s)).toBe(false);
    expect(readWalkGuideEnabled(memStorage({ 'note.smart.walkGuide': 'whatever' }))).toBe(true);
    const listener = vi.fn();
    const off = subscribeSmartPrefs(listener);
    writeWalkGuideEnabled(true, s);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });

  it('切换开关会通知订阅者；取消订阅后不再收到通知', () => {
    const s = memStorage();
    const listener = vi.fn();
    const off = subscribeSmartPrefs(listener);
    writeRelatedEnabled(false, s);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    writeRelatedEnabled(true, s);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
