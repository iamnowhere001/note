import { describe, expect, it } from 'vitest';
import { parseHash } from './router.ts';
import { viewIdForRoute } from './routeView.ts';

describe('路由 → 可预取视图映射', () => {
  it.each([
    ['#/review', 'review'],
    ['#/weekly/2026-12-21', 'weekly'],
    ['#/random', 'random'],
    ['#/random/map', 'map'],
    ['#/map', 'map'],
    ['#/learn/01', 'learn'],
    ['#/stats', 'stats'],
    ['#/docs/kb1/doc1', 'docs'],
    ['#/trash', 'settings'],
    ['#/settings', 'settings'],
    ['#/conflicts', 'conflicts'],
    ['#/capsules', 'capsules'],
    ['#/onthisday', 'onthisday'],
  ])('%s → %s', (hash, viewId) => {
    expect(viewIdForRoute(parseHash(hash))).toBe(viewId);
  });

  it('首页 / 标签页 / 主题页没有独立懒加载分块', () => {
    expect(viewIdForRoute(parseHash('#/'))).toBeNull();
    expect(viewIdForRoute(parseHash('#/tags/work'))).toBeNull();
    expect(viewIdForRoute(parseHash('#/topic/t1'))).toBeNull();
  });
});
