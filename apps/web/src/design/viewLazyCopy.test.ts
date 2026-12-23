import { describe, expect, it } from 'vitest';
import {
  BACK_TIMELINE_LABEL,
  monthLabel,
  statsCompactNumber,
  statsHourAxisLabel,
  statsTrendAverageLabel,
  statsYearLabel,
  weekdayShort,
} from './viewLazyCopy.ts';

describe('懒加载视图文案模板', () => {
  it('日期与图表轴标签：月份、星期、年份与小时点', () => {
    expect(monthLabel(12)).toBe('12月');
    expect(weekdayShort(0)).toBe('周一');
    expect(weekdayShort(6)).toBe('周日');
    expect(weekdayShort(9)).toBe('周');
    expect(statsYearLabel(2026)).toBe('2026年');
    expect(statsHourAxisLabel(6)).toBe('6点');
    expect(BACK_TIMELINE_LABEL).toBe('返回时间线');
  });

  it('趋势图纵轴紧凑数字：千 / 万 / 十万边界与月均文案', () => {
    expect(statsCompactNumber(999)).toBe('999');
    expect(statsCompactNumber(1200)).toBe('1.2千');
    expect(statsCompactNumber(12000)).toBe('1.2万');
    expect(statsCompactNumber(120000)).toBe('12万');
    expect(statsTrendAverageLabel(1234.6)).toBe('有记录月均 1.2千');
  });
});
