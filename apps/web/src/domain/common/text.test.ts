import { describe, expect, it } from 'vitest';
import { hashText as annotationHashText } from '../ai/annotationKeys.ts';
import { hashText as layoutHashText } from '../map/mapLayout.ts';
import { hashText, truncate } from './text.ts';

describe('领域共享文本工具', () => {
  it('hashText 保持 FNV-1a 32 位标准向量与无符号输出', () => {
    expect(hashText('')).toBe(0x811c9dc5);
    expect(hashText('a')).toBe(0xe40c292c);
    expect(hashText('foobar')).toBe(0xbf9cf968);
    expect(hashText('hello')).toBe(0x4f9f2cab);
    expect(hashText('正文一')).toBe(0xf84e7d5d);
    for (const value of ['', 'a', 'hello', '正文一', '😀emoji']) {
      const hash = hashText(value);
      expect(Number.isInteger(hash)).toBe(true);
      expect(hash).toBeGreaterThanOrEqual(0);
      expect(hash).toBeLessThanOrEqual(0xffffffff);
    }
  });

  it('hashText 兼容导出与共享实现一致', () => {
    expect(annotationHashText('正文一')).toBe(hashText('正文一'));
    expect(layoutHashText('region-1')).toBe(hashText('region-1'));
  });

  it('truncate 按 Unicode 码点截断并补省略号，不拆代理对', () => {
    expect(truncate('短文本', 10)).toBe('短文本');
    expect(truncate('正好五个字', 5)).toBe('正好五个字');
    expect(truncate('超过上限的文本', 4)).toBe('超过上限…');
    expect(truncate('😀😀😀', 2)).toBe('😀😀…');
    expect(truncate('😀😀', 1)).toBe('😀…');
    expect(truncate('', 0)).toBe('');
    expect(truncate('非空', 0)).toBe('…');
  });
});
