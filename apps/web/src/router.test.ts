import { describe, expect, it } from 'vitest';
import { parseHash } from './router.ts';

describe('hash 路由解析', () => {
  it('识别各视图与带编码的标签 / 定位卡片', () => {
    expect(parseHash('')).toEqual({ view: 'all', tagKey: null, focusId: null });
    expect(parseHash('#/review')).toEqual({ view: 'review', tagKey: null, focusId: null });
    expect(parseHash('#/settings')).toEqual({ view: 'settings', tagKey: null, focusId: null });
    expect(parseHash('#/tags/%E5%B7%A5%E4%BD%9C%2F%E8%AE%B0%E5%BD%95')).toEqual({
      view: 'tag',
      tagKey: '工作/记录',
      focusId: null,
    });
    expect(parseHash('#/note/abc-123')).toEqual({ view: 'all', tagKey: null, focusId: 'abc-123' });
  });

  it('非法百分号编码不抛异常（否则首屏渲染/路由切换会白屏）', () => {
    expect(() => parseHash('#/tags/%E0%A4%A')).not.toThrow();
    expect(parseHash('#/tags/%E0%A4%A')).toEqual({ view: 'tag', tagKey: '%E0%A4%A', focusId: null });
    expect(parseHash('#/note/%zz')).toEqual({ view: 'all', tagKey: null, focusId: '%zz' });
  });
});