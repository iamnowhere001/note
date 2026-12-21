import { describe, expect, it } from 'vitest';
import { applyTagCompletion, createTagOption, detectTagToken, filterTagCandidates } from './tagCompletion.ts';

describe('标签补全：识别当前片段', () => {
  it('行首、空白、中文标点后的 # 可触发补全', () => {
    expect(detectTagToken('#读', 2)).toEqual({ start: 0, end: 2, prefix: '读' });
    expect(detectTagToken('今天 #读书/认', 8)).toEqual({ start: 3, end: 8, prefix: '读书/认' });
    expect(detectTagToken('（#工作）', 4)).toEqual({ start: 1, end: 4, prefix: '工作' });
    expect(detectTagToken('写 #', 3)).toEqual({ start: 2, end: 3, prefix: '' });
    expect(detectTagToken('写 #5%的', 6)).toEqual({ start: 2, end: 6, prefix: '5%的' });
    expect(detectTagToken('写 #读书·笔记 后面', 7)).toEqual({ start: 2, end: 8, prefix: '读书·笔' });
  });

  it('URL 片段、单词中间的 #、普通文字不触发', () => {
    expect(detectTagToken('https://x.com/#abc', 19)).toBeNull();
    expect(detectTagToken('a#b', 3)).toBeNull();
    expect(detectTagToken('C#', 2)).toBeNull();
    expect(detectTagToken('普通文字', 4)).toBeNull();
    expect(detectTagToken('#标签 后面', 6)).toBeNull();
  });

  it('光标在已有标签中间时，结束位置覆盖整个标签以便整段替换', () => {
    expect(detectTagToken('#读书笔记 后', 2)).toEqual({ start: 0, end: 5, prefix: '读' });
  });
});

describe('标签补全：候选与替换', () => {
  const tags = [
    { key: '读书', name: '读书', count: 5 },
    { key: '读书/认知', name: '读书/认知', count: 2 },
    { key: '工作', name: '工作', count: 3 },
  ];

  it('按前缀匹配并限制数量；空前缀返回最近/常用', () => {
    expect(filterTagCandidates(tags, '读').map((t) => t.name)).toEqual(['读书', '读书/认知']);
    expect(filterTagCandidates(tags, '')).toHaveLength(3);
    expect(filterTagCandidates(tags, 'x')).toEqual([]);
    expect(filterTagCandidates(tags, '', 1)).toHaveLength(1);
  });

  it('创建新标签：非空、合法且无完全同名候选', () => {
    expect(createTagOption('新标签', tags)).toBe('新标签');
    expect(createTagOption('读书', tags)).toBeNull();
    expect(createTagOption('', tags)).toBeNull();
    expect(createTagOption('a b', tags)).toBeNull();
    expect(createTagOption('a/b/c/d/e', tags)).toBeNull();
  });

  it('接受补全：整段替换，光标落在标签之后', () => {
    const value = '今天 #读 和 #工作';
    const token = detectTagToken(value, 5)!;
    const res = applyTagCompletion(value, token, '读书/认知');
    expect(res.value).toBe('今天 #读书/认知 和 #工作');
    expect(res.caret).toBe(9);
    expect(res.value.slice(0, res.caret)).toBe('今天 #读书/认知');
  });

  it('后面已有空白时不重复补空格', () => {
    const value = '#读 后面';
    const res = applyTagCompletion(value, detectTagToken(value, 2)!, '读书');
    expect(res.value).toBe('#读书 后面');
    expect(res.caret).toBe(3);
  });

  it('在末尾接受补全时追加一个空格', () => {
    const res = applyTagCompletion('#工', detectTagToken('#工', 2)!, '工作');
    expect(res.value).toBe('#工作 ');
    expect(res.caret).toBe(4);
  });
});
