import { afterEach, describe, expect, it, vi } from 'vitest';
import { readMyColors, rememberMyColor } from './inlineColorPrefs.ts';

function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  });
  return data;
}

describe('我的配色本机记忆（M104-01）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('记住颜色：归一小写、按 角色+色值 去重置顶、最多 8 个', () => {
    const data = stubStorage();
    expect(readMyColors()).toEqual([]);
    for (let i = 0; i < 10; i++) rememberMyColor(`#AA00${String(i).padStart(2, '0')}`, 'text');
    expect(readMyColors()).toHaveLength(8);
    expect(readMyColors()[0]).toEqual({ hex: '#aa0009', kind: 'text' });
    rememberMyColor('#AA0005', 'text');
    expect(readMyColors()[0]).toEqual({ hex: '#aa0005', kind: 'text' });
    expect(readMyColors().filter((e) => e.hex === '#aa0005')).toHaveLength(1);
    rememberMyColor('#aa0005', 'bg');
    expect(readMyColors().filter((e) => e.hex === '#aa0005')).toHaveLength(2);
    expect(JSON.parse(data.get('note.docs.myColors') ?? '[]')).toEqual(readMyColors());
  });

  it('非法值忽略，存储损坏 / 不可用时安全回落', () => {
    stubStorage({ 'note.docs.myColors': '{坏数据' });
    expect(readMyColors()).toEqual([]);
    stubStorage({
      'note.docs.myColors': JSON.stringify([
        { hex: '#abc', kind: 'text' },
        { hex: 'red', kind: 'text' },
        { hex: '#abcdef', kind: 'bg' },
        { hex: '#123456', kind: 'other' },
        42,
      ]),
    });
    expect(readMyColors()).toEqual([
      { hex: '#aabbcc', kind: 'text' },
      { hex: '#abcdef', kind: 'bg' },
    ]);
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(readMyColors()).toEqual([]);
    // 存储不可写时仍返回本次会话的列表（格式化不受影响），只是重启后不保留
    expect(rememberMyColor('#2a6bb5', 'text')).toEqual([{ hex: '#2a6bb5', kind: 'text' }]);
  });
});