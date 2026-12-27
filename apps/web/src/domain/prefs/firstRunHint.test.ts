import { describe, expect, it } from 'vitest';
import { FIRST_RUN_HINT_KEY, dismissFirstRunHint, firstRunHintDismissed } from './firstRunHint.ts';
import type { PrefStorage } from './localPref.ts';

function memoryStorage(initial: Record<string, string> = {}): PrefStorage {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('首启轻提示（本机记忆）', () => {
  it('全新设备默认未关闭；点过「知道了」后记住已关闭', () => {
    const s = memoryStorage();
    expect(firstRunHintDismissed(s)).toBe(false);
    dismissFirstRunHint(s);
    expect(s.getItem(FIRST_RUN_HINT_KEY)).toBe('dismissed');
    expect(firstRunHintDismissed(s)).toBe(true);
  });

  it('坏值与存储异常都回退为未关闭，写入失败不抛错', () => {
    expect(firstRunHintDismissed(memoryStorage({ [FIRST_RUN_HINT_KEY]: 'maybe' }))).toBe(false);
    expect(firstRunHintDismissed(null)).toBe(false);
    const broken: PrefStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(firstRunHintDismissed(broken)).toBe(false);
    expect(() => dismissFirstRunHint(broken)).not.toThrow();
  });
});
