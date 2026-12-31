import { describe, expect, it } from 'vitest';
import { parseHash } from './router.ts';
import { shouldAnimateRoute, supportsViewTransition } from './viewTransition.ts';

describe('路由切换转场判定（M184-01）', () => {
  it('顶层视图切换需要转场', () => {
    expect(shouldAnimateRoute(parseHash('#/'), parseHash('#/stats'))).toBe(true);
    expect(shouldAnimateRoute(parseHash('#/stats'), parseHash('#/review'))).toBe(true);
    expect(shouldAnimateRoute(parseHash('#/review'), parseHash('#/'))).toBe(true);
  });

  it('首页内日期 / 分类筛选不触发转场', () => {
    const home = parseHash('#/');
    expect(shouldAnimateRoute(home, parseHash('#/date/2026-12-31'))).toBe(false);
    expect(shouldAnimateRoute(parseHash('#/date/2026-12-31'), parseHash('#/category/has-link'))).toBe(false);
    expect(shouldAnimateRoute(parseHash('#/category/has-link'), home)).toBe(false);
  });

  it('标签↔标签不触发转场，标签↔首页触发', () => {
    expect(shouldAnimateRoute(parseHash('#/tags/%E8%AF%BB%E4%B9%A6'), parseHash('#/tags/%E5%B7%A5%E4%BD%9C'))).toBe(
      false,
    );
    expect(shouldAnimateRoute(parseHash('#/tags/%E8%AF%BB%E4%B9%A6'), parseHash('#/'))).toBe(true);
  });

  it('设置浮层开合不触发转场（覆盖层下视图不变）', () => {
    expect(shouldAnimateRoute(parseHash('#/'), parseHash('#/settings'))).toBe(false);
    expect(shouldAnimateRoute(parseHash('#/settings'), parseHash('#/'))).toBe(false);
  });

  it('换周 / 换讲次需要转场；知识库路由不参与转场（阅读位置恢复依赖同步提交与滚动事件时序）', () => {
    expect(shouldAnimateRoute(parseHash('#/weekly'), parseHash('#/weekly/2026-12-14'))).toBe(true);
    expect(shouldAnimateRoute(parseHash('#/learn'), parseHash('#/learn/check'))).toBe(true);
    expect(shouldAnimateRoute(parseHash('#/docs'), parseHash('#/docs/kb1'))).toBe(false);
    expect(shouldAnimateRoute(parseHash('#/docs/kb1'), parseHash('#/docs/kb1/d1'))).toBe(false);
    expect(shouldAnimateRoute(parseHash('#/'), parseHash('#/docs'))).toBe(false);
  });

  it('不支持 View Transitions 的环境返回 false', () => {
    expect(supportsViewTransition(undefined)).toBe(false);
    expect(supportsViewTransition({} as Document)).toBe(false);
    const doc = { startViewTransition: () => ({}) } as unknown as Document;
    expect(supportsViewTransition(doc)).toBe(true);
  });
});
