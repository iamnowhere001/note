import { describe, expect, it } from 'vitest';
import { applySearchCompletion, detectSearchCompletion, searchTokenLabel } from './searchCompletion.ts';

const TAGS = [
  { key: '读书/认知', name: '读书/认知', count: 3 },
  { key: '睡眠', name: '睡眠', count: 2 },
  { key: '生活', name: '生活', count: 1 },
];

describe('搜索框字段与标签补全', () => {
  it('输入 # 前缀时补全标签，并整段替换已有前缀', () => {
    const comp = detectSearchCompletion('睡 #读', 4, TAGS);
    expect(comp?.options.map((o) => o.label)).toEqual(['#读书/认知']);
    const res = applySearchCompletion('睡 #读', comp!, comp!.options[0]!);
    expect(res.value).toBe('睡 #读书/认知 ');
    expect(res.caret).toBe(res.value.length);
    expect(detectSearchCompletion('#不存在的标签', 7, TAGS)).toBeNull();
  });

  it('输入字段前缀时补全 has:image / is:pinned / after: / before:', () => {
    expect(detectSearchCompletion('ha', 2, TAGS)?.options.map((o) => o.insert)).toEqual(['has:image']);
    expect(detectSearchCompletion('i', 1, TAGS)?.options.map((o) => o.insert)).toEqual(['is:pinned']);
    expect(detectSearchCompletion('a', 1, TAGS)?.options.map((o) => o.insert)).toEqual(['after:']);
    expect(detectSearchCompletion('before 睡眠 b', 11, TAGS)?.options.map((o) => o.insert)).toEqual(['before:']);
    expect(detectSearchCompletion('has:image', 9, TAGS)).toBeNull();
    expect(detectSearchCompletion('普通词', 3, TAGS)).toBeNull();
  });

  it('已有后续词时只替换当前词，不重复补空格', () => {
    const value = 'ha 睡眠';
    const comp = detectSearchCompletion(value, 2, TAGS);
    const res = applySearchCompletion(value, comp!, comp!.options[0]!);
    expect(res.value).toBe('has:image 睡眠');
    expect(res.caret).toBe('has:image'.length);
    const tail = 'a 睡眠';
    const tailComp = detectSearchCompletion(tail, 1, TAGS);
    expect(applySearchCompletion(tail, tailComp!, tailComp!.options[0]!).value).toBe('after: 睡眠');
  });

  it('搜索条件标签把标签与字段翻译成人话', () => {
    expect(searchTokenLabel('#睡眠')).toBe('标签：#睡眠');
    expect(searchTokenLabel('has:image')).toBe('仅有图片');
    expect(searchTokenLabel('is:pinned')).toBe('置顶');
    expect(searchTokenLabel('after:2026-01-01')).toBe('晚于 2026-01-01');
    expect(searchTokenLabel('before:2026-02-01')).toBe('早于 2026-02-01');
    expect(searchTokenLabel('睡觉')).toBe('含「睡觉」');
  });
});
