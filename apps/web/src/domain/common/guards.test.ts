import { describe, expect, it } from 'vitest';
import { isRecord as llmIsRecord } from '../ai/llm.ts';
import { isRecord } from './guards.ts';

describe('领域共享类型守卫', () => {
  it('isRecord 只接受非空且非数组的对象', () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord({ notes: [] })).toBe(true);
    expect(isRecord(Object.create(null))).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord(undefined)).toBe(false);
    expect(isRecord('text')).toBe(false);
    expect(isRecord(1)).toBe(false);
    expect(isRecord(true)).toBe(false);
    expect(isRecord(() => undefined)).toBe(false);
  });

  it('llm 兼容导出与共享守卫一致', () => {
    for (const value of [{}, [], null, undefined, 'x', 0]) {
      expect(llmIsRecord(value)).toBe(isRecord(value));
    }
  });
});
