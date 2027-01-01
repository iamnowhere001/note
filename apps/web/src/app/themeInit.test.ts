import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const script = readFileSync(fileURLToPath(new URL('../../public/theme-init.js', import.meta.url)), 'utf8');

function runThemeInit(initial: Record<string, string>, throwOnRead = false) {
  const dataset: Record<string, string> = {};
  const vars = new Map<string, string>();
  const localStorage = {
    getItem(key: string) {
      if (throwOnRead) throw new Error('denied');
      return Object.prototype.hasOwnProperty.call(initial, key) ? initial[key] : null;
    },
  };
  const document = {
    documentElement: {
      dataset,
      style: { setProperty: (name: string, value: string) => void vars.set(name, value) },
    },
  };
  // 与 index.html 的普通脚本同一执行方式：顶层 this/var 不影响 mock 入参
  new Function('localStorage', 'document', script)(localStorage, document);
  return { dataset, vars };
}

describe('首帧主题与阅读字体预写（M186-01）', () => {
  it('主题偏好按 dark / system / light 落 data-theme', () => {
    expect(runThemeInit({ 'note.theme': 'dark' }).dataset.theme).toBe('dark');
    expect(runThemeInit({ 'note.theme': 'light' }).dataset.theme).toBe('light');
    expect(runThemeInit({ 'note.theme': 'system' }).dataset.theme).toBeUndefined();
  });

  it('字体偏好首帧前写入三个根变量（含未知值逐字段回退默认）', () => {
    const custom = runThemeInit({
      'note.font.prefs': JSON.stringify({ family: 'kai', size: 17, leading: 'loose' }),
    });
    expect(custom.vars.get('--reading-font')).toContain('Kaiti SC');
    expect(custom.vars.get('--reading-size')).toBe('17px');
    expect(custom.vars.get('--reading-leading')).toBe('2.1');

    const fallback = runThemeInit({
      'note.font.prefs': JSON.stringify({ family: 'wat', size: 99, leading: 'wat' }),
    });
    expect(fallback.vars.get('--reading-font')).toBe('var(--font-sans)');
    expect(fallback.vars.get('--reading-size')).toBe('14px');
    expect(fallback.vars.get('--reading-leading')).toBe('1.85');
  });

  it('缺省 / 坏 JSON / 数组 / 存储不可用不写字体变量也不抛错', () => {
    expect(runThemeInit({}).vars.size).toBe(0);
    expect(runThemeInit({ 'note.font.prefs': '{bad' }).vars.size).toBe(0);
    expect(runThemeInit({ 'note.font.prefs': '[]' }).vars.size).toBe(0);
    const denied = runThemeInit({ 'note.font.prefs': '{}' }, true);
    expect(denied.vars.size).toBe(0);
    expect(denied.dataset.theme).toBe('light');
  });
});
