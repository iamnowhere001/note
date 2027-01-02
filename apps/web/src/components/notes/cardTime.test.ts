import { describe, expect, it } from 'vitest';
import { cardTimeText } from './cardTime.ts';

describe('卡片时间文案（全端统一精简）', () => {
  const now = new Date(2027, 2, 15, 10, 0).getTime();

  it('当天卡片只给时分，日期交给日分组头', () => {
    expect(cardTimeText(new Date(2027, 2, 15, 9, 5).getTime(), now)).toBe('09:05');
  });

  it('同年其他日期补月日，仍保留时分', () => {
    expect(cardTimeText(new Date(2027, 0, 5, 0, 3).getTime(), now)).toBe('01-05 00:03');
  });

  it('跨年卡片保留完整日期，避免年份歧义', () => {
    expect(cardTimeText(new Date(2026, 11, 31, 8, 0).getTime(), now)).toBe('2026-12-31 08:00');
  });
});
