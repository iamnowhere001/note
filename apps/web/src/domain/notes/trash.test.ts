import { describe, expect, it } from 'vitest';
import { TRASH_RETENTION_DAYS, TRASH_TTL_MS, trashStatus } from './trash.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 20, 12, 0, 0).getTime();

describe('回收站 30 天到期计算', () => {
  it('刚删除剩余 30 天，删除时间来自便保留 30 天', () => {
    expect(TRASH_RETENTION_DAYS).toBe(30);
    expect(TRASH_TTL_MS).toBe(30 * DAY);
    expect(trashStatus(NOW, NOW)).toEqual({ expiresAt: NOW + TRASH_TTL_MS, daysLeft: 30, expired: false });
    expect(trashStatus(NOW - 1000, NOW)).toMatchObject({ daysLeft: 30, expired: false });
    // 页面时钟落后于刚写入的删除时间时仍封顶 30 天
    expect(trashStatus(NOW + 30_000, NOW)).toMatchObject({ daysLeft: 30, expired: false });
  });

  it('按整天向上取整：剩 1 小时显示还有 1 天，剩 29 天整显示 29 天', () => {
    expect(trashStatus(NOW - (30 * DAY - 60 * 60 * 1000), NOW)).toMatchObject({ daysLeft: 1, expired: false });
    expect(trashStatus(NOW - DAY, NOW)).toMatchObject({ daysLeft: 29, expired: false });
    expect(trashStatus(NOW - 29 * DAY, NOW)).toMatchObject({ daysLeft: 1, expired: false });
  });

  it('满 30 天及之后判定到期；未删除返回 null', () => {
    expect(trashStatus(NOW - TRASH_TTL_MS, NOW)).toMatchObject({ daysLeft: 0, expired: true });
    expect(trashStatus(NOW - TRASH_TTL_MS - 1, NOW)).toMatchObject({ daysLeft: 0, expired: true });
    expect(trashStatus(null, NOW)).toBeNull();
  });
});
