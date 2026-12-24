import { describe, expect, it } from 'vitest';
import { detectMentionToken, filterMentionOptions, mentionLabel } from './mention.ts';

describe('@memo 提及识别与候选', () => {
  it('光标前的 @查询词 可识别，中文与英文前缀都支持', () => {
    expect(detectMentionToken('今天想到 @', 6)).toEqual({ start: 5, end: 6, prefix: '' });
    expect(detectMentionToken('今天想到 @读书', 8)).toEqual({ start: 5, end: 8, prefix: '读书' });
    expect(detectMentionToken('see @abc def', 8)).toEqual({ start: 4, end: 8, prefix: 'abc' });
  });

  it('邮箱与词中的 @ 不触发提及', () => {
    expect(detectMentionToken('mail@example.com', 16)).toBeNull();
    expect(detectMentionToken('abc@def', 7)).toBeNull();
    expect(detectMentionToken('换行后\n@x', 6)).toEqual({ start: 4, end: 6, prefix: 'x' });
  });

  it('提及标签去标签、去标记并截断', () => {
    expect(mentionLabel('**加粗重点** #读书 第二行')).toBe('加粗重点 第二行');
    expect(mentionLabel('#只有标签')).toBe('');
    expect(mentionLabel('一二三四五六七八九十一二三四五六七八')).toBe('一二三四五六七八九十一二三四五六…');
  });

  it('候选按查询词过滤、排除当前笔记并保持最近顺序', () => {
    const targets = [
      { id: 'a', content: '关于 睡眠 的笔记' },
      { id: 'b', content: '**读书** #学习 摘要' },
      { id: 'c', content: '又一条睡眠记录' },
    ];
    expect(filterMentionOptions(targets, '').map((o) => o.id)).toEqual(['a', 'b', 'c']);
    expect(filterMentionOptions(targets, '睡眠').map((o) => o.id)).toEqual(['a', 'c']);
    expect(filterMentionOptions(targets, '学习').map((o) => o.id)).toEqual(['b']);
    expect(filterMentionOptions(targets, '', 'b').map((o) => o.id)).toEqual(['a', 'c']);
    expect(filterMentionOptions(targets, '不存在')).toEqual([]);
    const [first] = filterMentionOptions(targets, '睡眠');
    expect(first).toEqual({ id: 'a', label: '关于 睡眠 的笔记', snippet: '关于 睡眠 的笔记' });
  });
});