import { describe, expect, it } from 'vitest';
import { findMatches, replaceAllMatches, replaceMatch, titleHasMatch } from './findReplace.ts';

describe('文档查找替换（M68-02）', () => {
  it('默认大小写不敏感并给出行号；可切大小写敏感', () => {
    const text = 'Alpha beta\nalpha BETA';
    expect(findMatches(text, 'alpha').map((m) => m.start)).toEqual([0, 11]);
    expect(findMatches(text, 'alpha')[1]?.line).toBe(2);
    expect(findMatches(text, 'alpha', { caseSensitive: true })).toHaveLength(1);
    expect(findMatches(text, '')).toEqual([]);
  });

  it('替换单个命中不展开 $ 模式', () => {
    const text = 'foo foo';
    const m = findMatches(text, 'foo')[1]!;
    expect(replaceMatch(text, m, '$1-$&')).toBe('foo $1-$&');
  });

  it('全部替换一次完成并返回次数；无命中不改文本', () => {
    expect(replaceAllMatches('a b a', 'a', 'X')).toEqual({ text: 'X b X', count: 2 });
    expect(replaceAllMatches('abc', 'z', 'X')).toEqual({ text: 'abc', count: 0 });
  });

  it('标题命中单独判定', () => {
    expect(titleHasMatch('第一章 引言', '引言')).toBe(true);
    expect(titleHasMatch('第一章 引言', '结语')).toBe(false);
  });
});
