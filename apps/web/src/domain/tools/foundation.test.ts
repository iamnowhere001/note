import { describe, expect, it } from 'vitest';
import {
  FOUNDATION_GROUPS,
  FOUNDATION_ID,
  FOUNDATION_STONES,
  foundationHash,
  foundationSections,
  foundationStone,
  parseFoundationRoute,
  stonesOfTier,
} from './foundation.ts';

describe('基本世界观 · 地基数据', () => {
  it('六块基石与 001–006 一一对应，顺序与讲次一致', () => {
    expect(FOUNDATION_STONES.map((s) => s.toolId)).toEqual(['001', '002', '003', '004', '005', '006']);
    expect(FOUNDATION_STONES.map((s) => s.no)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(FOUNDATION_STONES.map((s) => s.name)).toEqual(['叙事', '重尾', '能动', '约束', '可能', '内核']);
  });

  it('每块基石都有问题、判词、三段以上解读、读偏提醒、自检问句与托住的板块', () => {
    for (const stone of FOUNDATION_STONES) {
      expect(stone.question.length, stone.name).toBeGreaterThan(4);
      expect(stone.oneLine.length, stone.name).toBeGreaterThan(8);
      expect(stone.reading.length, stone.name).toBeGreaterThanOrEqual(3);
      for (const paragraph of stone.reading) expect(paragraph.length, stone.name).toBeGreaterThan(60);
      expect(stone.overturns.length, stone.name).toBeGreaterThan(6);
      expect(stone.misread.length, stone.name).toBeGreaterThan(16);
      expect(stone.lever.length, stone.name).toBeGreaterThan(10);
      expect(stone.ask.endsWith('？'), stone.name).toBe(true);
      expect(stone.supports.length, stone.name).toBeGreaterThanOrEqual(3);
      for (const support of stone.supports) {
        expect(support.ordinal >= '02' && support.ordinal <= '09', support.name).toBe(true);
        expect(support.reason.length, support.name).toBeGreaterThan(8);
      }
    }
  });

  it('三组结构：一条第一性原理 + 四块世界设定 + 一个行动者', () => {
    expect(FOUNDATION_GROUPS.map((g) => g.key)).toEqual(['principle', 'world', 'agent']);
    expect(stonesOfTier('principle').map((s) => s.toolId)).toEqual(['001']);
    expect(stonesOfTier('world').map((s) => s.toolId)).toEqual(['002', '003', '004', '005']);
    expect(stonesOfTier('agent').map((s) => s.toolId)).toEqual(['006']);
  });

  it('99 讲的后八个板块（02–09）都至少被一块基石托住', () => {
    const sections = foundationSections();
    expect(sections.map((s) => s.ordinal)).toEqual(['02', '03', '04', '05', '06', '07', '08', '09']);
    for (const section of sections) expect(section.stones.length, section.name).toBeGreaterThan(0);
    const used = new Set(FOUNDATION_STONES.filter((s) => s.supports.length > 0).map((s) => s.toolId));
    expect(used.size).toBe(6);
  });

  it('地基路由：#/learn/diji 与 #/learn/diji/<基石>；其他 id 不误判', () => {
    expect(parseFoundationRoute(null)).toBeNull();
    expect(parseFoundationRoute('jiujiang')).toBeNull();
    expect(parseFoundationRoute('001')).toBeNull();
    expect(parseFoundationRoute(FOUNDATION_ID)).toEqual({ focus: null });
    expect(parseFoundationRoute('diji/001')).toEqual({ focus: '001' });
    expect(parseFoundationRoute('diji/006')).toEqual({ focus: '006' });
    expect(parseFoundationRoute('diji/999')).toEqual({ focus: null });
    expect(foundationHash()).toBe('#/learn/deep/worldview');
    expect(foundationHash('003')).toBe('#/learn/deep/worldview/003');
    expect(foundationHash('999')).toBe('#/learn/deep/worldview');
    expect(foundationStone('001')?.name).toBe('叙事');
    expect(foundationStone('038')).toBeNull();
  });
});