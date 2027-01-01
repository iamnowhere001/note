import { describe, expect, it, vi } from 'vitest';
import type { PrefStorage } from '../prefs/localPref.ts';
import { LLM_TASK_IDS } from './taskRegistry.ts';
import {
  LLM_TASK_FLAGS_KEY,
  defaultLlmTaskFlags,
  isLlmTaskEnabled,
  readLlmTaskFlags,
  subscribeLlmTaskFlags,
  writeLlmTaskFlag,
} from './taskFlags.ts';

function memStorage(initial: Record<string, string> = {}): PrefStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe('大模型功能开关（M104-04）：默认全开、只存关闭项、独立订阅', () => {
  it('缺省、坏 JSON、数组或非对象值一律回退默认全开', () => {
    expect(readLlmTaskFlags(memStorage())).toEqual(defaultLlmTaskFlags());
    expect(readLlmTaskFlags(memStorage({ [LLM_TASK_FLAGS_KEY]: '{bad' }))).toEqual(defaultLlmTaskFlags());
    expect(readLlmTaskFlags(memStorage({ [LLM_TASK_FLAGS_KEY]: '[]' }))).toEqual(defaultLlmTaskFlags());
    expect(readLlmTaskFlags(memStorage({ [LLM_TASK_FLAGS_KEY]: '"off"' }))).toEqual(defaultLlmTaskFlags());
    expect(readLlmTaskFlags(null)).toEqual(defaultLlmTaskFlags());
    for (const id of LLM_TASK_IDS) expect(isLlmTaskEnabled(id, memStorage())).toBe(true);
  });

  it('写入关闭只落该任务 false，重开恢复默认全开；未知字段忽略', () => {
    const s = memStorage({
      [LLM_TASK_FLAGS_KEY]: JSON.stringify({ 'annotation.weekly': false, 'unknown.task': false }),
    });
    expect(readLlmTaskFlags(s)).toEqual({ ...defaultLlmTaskFlags(), 'annotation.weekly': false });
    expect(isLlmTaskEnabled('annotation.weekly', s)).toBe(false);
    expect(isLlmTaskEnabled('annotation.single', s)).toBe(true);

    writeLlmTaskFlag('annotation.pair', false, s);
    expect(JSON.parse(s.data.get(LLM_TASK_FLAGS_KEY) ?? '{}')).toEqual({
      'annotation.pair': false,
      'annotation.weekly': false,
    });

    writeLlmTaskFlag('annotation.weekly', true, s);
    writeLlmTaskFlag('annotation.pair', true, s);
    expect(JSON.parse(s.data.get(LLM_TASK_FLAGS_KEY) ?? 'null')).toEqual({});
    expect(isLlmTaskEnabled('annotation.weekly', s)).toBe(true);
  });

  it('同一原始串只解析一次，写入与外部修改都实时生效', () => {
    const s = memStorage({ [LLM_TASK_FLAGS_KEY]: JSON.stringify({ 'annotation.weekly': false }) });
    const spy = vi.spyOn(JSON, 'parse');
    try {
      expect(isLlmTaskEnabled('annotation.weekly', s)).toBe(false);
      const first = spy.mock.calls.length;
      expect(first).toBeGreaterThan(0);
      for (let i = 0; i < 100; i += 1) expect(isLlmTaskEnabled('annotation.weekly', s)).toBe(false);
      expect(spy.mock.calls.length).toBe(first);

      writeLlmTaskFlag('annotation.weekly', true, s);
      expect(isLlmTaskEnabled('annotation.weekly', s)).toBe(true);
      expect(spy.mock.calls.length).toBeGreaterThan(first);

      s.data.set(LLM_TASK_FLAGS_KEY, JSON.stringify({ 'map.insight': false }));
      expect(isLlmTaskEnabled('map.insight', s)).toBe(false);
      expect(isLlmTaskEnabled('annotation.weekly', s)).toBe(true);

      const snapshot = readLlmTaskFlags(s);
      snapshot['map.insight'] = true;
      expect(readLlmTaskFlags(s)['map.insight']).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  it('存储不可用不抛出；每次写入都会通知订阅者，退订后不再通知', () => {
    const broken: PrefStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(readLlmTaskFlags(broken)).toEqual(defaultLlmTaskFlags());
    expect(() => writeLlmTaskFlag('map.insight', false, broken)).not.toThrow();

    const listener = vi.fn();
    const off = subscribeLlmTaskFlags(listener);
    writeLlmTaskFlag('map.insight', false, memStorage());
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    writeLlmTaskFlag('map.insight', true, memStorage());
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
