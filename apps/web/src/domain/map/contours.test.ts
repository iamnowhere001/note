import { describe, expect, it } from 'vitest';
import { buildContourField, cachedContourField, contourHeightAt, type ContourRegion } from './contours.ts';

const HILLS: ContourRegion[] = [
  { id: 'a', x: 320, y: 280, radius: 110, height: 1 },
  { id: 'b', x: 680, y: 360, radius: 84, height: 0.72 },
];

describe('认知地图：等高线与星点（M43-01）', () => {
  it('空高地不生成任何等高线与星点', () => {
    expect(buildContourField([])).toEqual({ levels: [], stars: [] });
  });

  it('一片高地就有等高线，层数递增且路径是合法 M/L 子路径', () => {
    const field = buildContourField([HILLS[0]!]);
    expect(field.levels.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < field.levels.length; i += 1) {
      expect(field.levels[i]!.fraction).toBeGreaterThan(field.levels[i - 1]!.fraction);
    }
    for (const level of field.levels) {
      expect(level.d.startsWith('M')).toBe(true);
      expect(level.d).toContain('L');
      expect(level.d).not.toContain('NaN');
    }
    expect(field.levels.some((l) => l.major)).toBe(true);
    expect(field.stars.length).toBeGreaterThan(10);
    expect(field.stars.length).toBeLessThanOrEqual(240);
    for (const s of field.stars) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(1000);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(620);
      expect(s.opacity).toBeGreaterThan(0);
    }
  });

  it('两片高地的等高线比一片更丰富；同输入同输出（确定性）', () => {
    const one = buildContourField([HILLS[0]!]);
    const two = buildContourField(HILLS);
    const twoAgain = buildContourField(HILLS);
    expect(two.levels.reduce((n, l) => n + l.d.length, 0)).toBeGreaterThan(
      one.levels.reduce((n, l) => n + l.d.length, 0),
    );
    expect(JSON.stringify(twoAgain)).toBe(JSON.stringify(two));
  });

  it('等高线场按高地数组引用缓存：同引用复用同一结果，新数组重算（M184-01）', () => {
    const hills: ContourRegion[] = HILLS.map((h) => ({ ...h }));
    const first = cachedContourField(hills);
    expect(cachedContourField(hills)).toBe(first);
    expect(first).toEqual(buildContourField(hills));
    const next: ContourRegion[] = HILLS.map((h) => ({ ...h }));
    expect(cachedContourField(next)).not.toBe(first);
    expect(cachedContourField(next)).toEqual(buildContourField(next));
  });

  it('高度场在高地中心最高、远离高地后回落，且噪声只做轻微起伏', () => {
    const peak = contourHeightAt(HILLS[0]!.x, HILLS[0]!.y, HILLS);
    const far = contourHeightAt(60, 60, HILLS);
    const mid = contourHeightAt(HILLS[0]!.x + 90, HILLS[0]!.y, HILLS);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(far);
    expect(contourHeightAt(500, 300, HILLS)).toBe(contourHeightAt(500, 300, HILLS));
  });
});
