import { describe, expect, it } from 'vitest';
import { parseHash } from './router.ts';

describe('hash 路由解析', () => {
  it('识别各视图与带编码的标签 / 主题 / 定位卡片', () => {
    expect(parseHash('')).toEqual({ view: 'all', tagKey: null, focusId: null, topicId: null });
    expect(parseHash('#/review')).toEqual({ view: 'review', tagKey: null, focusId: null, topicId: null });
    expect(parseHash('#/weekly')).toEqual({ view: 'weekly', tagKey: null, focusId: null, topicId: null });
    expect(parseHash('#/conflicts')).toEqual({ view: 'conflicts', tagKey: null, focusId: null, topicId: null });
    expect(parseHash('#/settings')).toEqual({ view: 'settings', tagKey: null, focusId: null, topicId: null });
    expect(parseHash('#/capsules')).toEqual({ view: 'capsules', tagKey: null, focusId: null, topicId: null });
    expect(parseHash('#/onthisday')).toEqual({ view: 'onthisday', tagKey: null, focusId: null, topicId: null });
    expect(parseHash('#/tags/%E5%B7%A5%E4%BD%9C%2F%E8%AE%B0%E5%BD%95')).toEqual({
      view: 'tag',
      tagKey: '工作/记录',
      focusId: null,
      topicId: null,
    });
    expect(parseHash('#/note/abc-123')).toEqual({ view: 'all', tagKey: null, focusId: 'abc-123', topicId: null });
    expect(parseHash('#/topic/topic-1')).toEqual({ view: 'topic', tagKey: null, focusId: null, topicId: 'topic-1' });
    expect(parseHash('#/topic/%E4%B8%BB%E9%A2%98%201')).toEqual({
      view: 'topic',
      tagKey: null,
      focusId: null,
      topicId: '主题 1',
    });
  });

  it('非法百分号编码不抛异常（否则首屏渲染/路由切换会白屏）', () => {
    expect(() => parseHash('#/tags/%E0%A4%A')).not.toThrow();
    expect(parseHash('#/tags/%E0%A4%A')).toEqual({
      view: 'tag',
      tagKey: '%E0%A4%A',
      focusId: null,
      topicId: null,
    });
    expect(parseHash('#/note/%zz')).toEqual({ view: 'all', tagKey: null, focusId: '%zz', topicId: null });
    expect(parseHash('#/topic/%zz')).toEqual({ view: 'topic', tagKey: null, focusId: null, topicId: '%zz' });
  });

  it('空主题 id 回落到时间线', () => {
    expect(parseHash('#/topic/')).toEqual({ view: 'all', tagKey: null, focusId: null, topicId: null });
  });
});
