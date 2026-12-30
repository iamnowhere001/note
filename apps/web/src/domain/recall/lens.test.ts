import { describe, expect, it } from 'vitest';
import { parseHash } from '../../app/router.ts';
import { RECALL_LENS_TABS, currentLensKey } from './lens.ts';

describe('回看台时间镜头（ADR-0065）', () => {
  it('五枚镜头按 今日 → 本周 → 漫步 → 地图 → 统计 排列，指向五个既有回看路由', () => {
    expect(RECALL_LENS_TABS.map((t) => t.key)).toEqual(['review', 'weekly', 'random', 'map', 'stats']);
    expect(RECALL_LENS_TABS.map((t) => t.route)).toEqual(['#/review', '#/weekly', '#/random', '#/map', '#/stats']);
  });

  it('每条镜头路由仍由既有路由解析到对应视图（未新增路由）', () => {
    for (const tab of RECALL_LENS_TABS) {
      expect(parseHash(tab.route).view).toBe(tab.key);
      expect(currentLensKey(parseHash(tab.route).view)).toBe(tab.key);
    }
  });

  it('带参数的旧深链落在对应镜头：选周与旧 #/random/map', () => {
    expect(currentLensKey(parseHash('#/weekly/2026-12-28').view)).toBe('weekly');
    expect(currentLensKey(parseHash('#/random/map').view)).toBe('map');
  });

  it('非回看页没有镜头（返回 null）', () => {
    for (const view of [
      'all',
      'tag',
      'topic',
      'docs',
      'learn',
      'conflicts',
      'trash',
      'settings',
      'capsules',
      'onthisday',
    ]) {
      expect(currentLensKey(view)).toBeNull();
    }
  });
});
