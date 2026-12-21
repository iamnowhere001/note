import { describe, expect, it } from 'vitest';
import { pushReviewStatus } from './reviewStatusBridge.ts';

describe('菜单栏「今日是否已回顾」桥（M7-05）', () => {
  it('Web 端没有托盘：pushReviewStatus 安静返回，不抛错', async () => {
    await expect(pushReviewStatus(true)).resolves.toBeUndefined();
  });
});
