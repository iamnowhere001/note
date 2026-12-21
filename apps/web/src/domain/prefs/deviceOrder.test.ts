import { describe, expect, it } from 'vitest';
import { deviceKindOf, orderDevices, type DeviceOrderItem } from './deviceOrder.ts';

const d = (id: string, patch: Partial<DeviceOrderItem> = {}): DeviceOrderItem => ({
  id,
  platform: 'web',
  last_seen_at: null,
  created_at: 0,
  revoked_at: null,
  ...patch,
});

describe('同步设备会话排序', () => {
  it('当前设备始终置顶，即使它的最近活跃时间更早', () => {
    const list = [
      d('a', { last_seen_at: 900 }),
      d('current', { last_seen_at: 100 }),
      d('b', { last_seen_at: 500 }),
    ];
    expect(orderDevices(list, 'current').map((x) => x.id)).toEqual(['current', 'a', 'b']);
  });

  it('活跃设备按最近活跃倒序，从未活跃的排在活跃设备之后', () => {
    const list = [
      d('never', { last_seen_at: null, created_at: 999 }),
      d('old', { last_seen_at: 100 }),
      d('new', { last_seen_at: 800 }),
    ];
    expect(orderDevices(list, 'me').map((x) => x.id)).toEqual(['new', 'old', 'never']);
  });

  it('已撤销的永远沉底，当前设备若已撤销也不再置顶', () => {
    const list = [
      d('revoked', { last_seen_at: 999, revoked_at: 1000 }),
      d('me', { last_seen_at: 10, revoked_at: 2000 }),
      d('alive', { last_seen_at: 5 }),
    ];
    expect(orderDevices(list, 'me').map((x) => x.id)).toEqual(['alive', 'revoked', 'me']);
  });

  it('同活跃时间时按创建时间倒序，且不修改传入数组', () => {
    const input = [d('older', { last_seen_at: 100, created_at: 1 }), d('newer', { last_seen_at: 100, created_at: 2 })];
    const snapshot = input.map((x) => x.id);
    expect(orderDevices(input, 'nobody').map((x) => x.id)).toEqual(['newer', 'older']);
    expect(input.map((x) => x.id)).toEqual(snapshot);
  });

  it('平台归类：desktop / 移动端 / 默认网页端', () => {
    expect(deviceKindOf('desktop')).toBe('desktop');
    expect(deviceKindOf('ios')).toBe('phone');
    expect(deviceKindOf('android')).toBe('phone');
    expect(deviceKindOf('web')).toBe('web');
    expect(deviceKindOf('something-else')).toBe('web');
  });
});
