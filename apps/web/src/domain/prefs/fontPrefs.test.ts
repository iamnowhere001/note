import { describe, expect, it } from 'vitest';
import {
  applyFontPrefs,
  DEFAULT_FONT_PREFS,
  FONT_LEADING_VALUES,
  FONT_STACKS,
  normalizeFontPrefs,
  readFontPrefs,
  writeFontPrefs,
  type FontStorage,
} from './fontPrefs.ts';

function memoryStorage(initial: Record<string, string> = {}): FontStorage {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe('阅读字体偏好（设备本地）', () => {
  it('默认偏好：系统无衬线 / 14px / 默认行高', () => {
    expect(DEFAULT_FONT_PREFS).toEqual({ family: 'sans', size: 14, leading: 'default' });
    expect(readFontPrefs(memoryStorage())).toEqual(DEFAULT_FONT_PREFS);
    expect(readFontPrefs(null)).toEqual(DEFAULT_FONT_PREFS);
  });

  it('非法值逐项回退到默认值，合法字段保留', () => {
    expect(normalizeFontPrefs(null)).toEqual(DEFAULT_FONT_PREFS);
    expect(normalizeFontPrefs('serif')).toEqual(DEFAULT_FONT_PREFS);
    expect(normalizeFontPrefs({ family: 'comic', size: 99, leading: 'huge' })).toEqual(DEFAULT_FONT_PREFS);
    expect(normalizeFontPrefs({ family: 'serif', size: 18, leading: 'loose' })).toEqual({
      family: 'serif',
      size: 18,
      leading: 'loose',
    });
    expect(normalizeFontPrefs({ family: 'kai', size: '17', leading: 'snug' })).toEqual({
      family: 'kai',
      size: 14,
      leading: 'snug',
    });
    expect(normalizeFontPrefs({ family: 'fangsong', size: 13, leading: 'default' })).toEqual({
      family: 'fangsong',
      size: 13,
      leading: 'default',
    });
    expect(normalizeFontPrefs({ family: 'wenkai', size: 12, leading: 'default' })).toEqual({
      family: 'wenkai',
      size: 14,
      leading: 'default',
    });
  });

  it('读写往返保持偏好；损坏的 JSON 回退默认值', () => {
    const storage = memoryStorage();
    const prefs = { family: 'serif', size: 17, leading: 'loose' } as const;
    writeFontPrefs(prefs, storage);
    expect(readFontPrefs(storage)).toEqual(prefs);
    expect(readFontPrefs(memoryStorage({ 'note.font.prefs': '{broken' }))).toEqual(DEFAULT_FONT_PREFS);
  });

  it('存储抛错时读写不抛出，读取回退默认值', () => {
    const broken: FontStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(readFontPrefs(broken)).toEqual(DEFAULT_FONT_PREFS);
    expect(() => writeFontPrefs({ family: 'kai', size: 18, leading: 'snug' }, broken)).not.toThrow();
  });

  it('applyFontPrefs 写入 --reading-font / --reading-size / --reading-leading', () => {
    const vars = new Map<string, string>();
    const root = {
      style: {
        setProperty: (name: string, value: string) => {
          vars.set(name, value);
        },
      },
    };
    applyFontPrefs({ family: 'serif', size: 18, leading: 'loose' }, root);
    expect(vars.get('--reading-font')).toBe(FONT_STACKS.serif);
    expect(vars.get('--reading-size')).toBe('18px');
    expect(vars.get('--reading-leading')).toBe(FONT_LEADING_VALUES.loose);

    applyFontPrefs({ family: 'comic', size: 0, leading: 'x' } as never, root);
    expect(vars.get('--reading-font')).toBe(FONT_STACKS.sans);
    expect(vars.get('--reading-size')).toBe('14px');
    expect(vars.get('--reading-leading')).toBe(FONT_LEADING_VALUES.default);
  });
});
