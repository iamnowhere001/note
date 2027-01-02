import { describe, expect, it } from 'vitest';
import { COPY, syncStatusText } from './copy.ts';
import { SYNC_COPY, syncExpiredNotice, syncExpiredStatus, syncFailureNotice, syncOfflineNotice } from './syncCopy.ts';

describe('同步状态文案：登录失效显式提示（ADR-0066）', () => {
  const base = { protocolTooOld: false, email: null, online: true, syncing: false, pending: 0, lastSyncAt: null };

  it('登录失效时不再回落为仅本机：有待同步条数就一并说明', () => {
    expect(syncStatusText({ ...base, sessionExpired: true })).toBe(SYNC_COPY.syncAuthExpired);
    expect(syncStatusText({ ...base, sessionExpired: true, pending: 4 })).toBe('登录已失效 · 4 条待同步');
  });

  it('协议过旧优先于登录失效；未失效且无邮箱仍显示仅本机', () => {
    expect(syncStatusText({ ...base, sessionExpired: true, protocolTooOld: true })).toBe(COPY.syncOldClient);
    expect(syncStatusText({ ...base })).toBe('仅本机');
  });

  it('登录后同步状态保持原有口径', () => {
    const email = 'owner@example.com';
    expect(syncStatusText({ ...base, email, online: false, pending: 2 })).toBe('离线 · 2 条待同步');
    expect(syncStatusText({ ...base, email, syncing: true })).toBe('同步中…');
    expect(syncStatusText({ ...base, email, pending: 3 })).toBe('3 条待同步');
    expect(syncStatusText({ ...base, email, lastSyncAt: 100 })).toBe('已同步');
  });

  it('同步失败提示区分离线 / 超时 / 网络 / 服务端，并带待同步条数（M196-01）', () => {
    expect(syncFailureNotice('timeout', 0)).toBe('连接同步服务超时，稍后会自动重试');
    expect(syncFailureNotice('timeout', 3)).toBe('连接同步服务超时，稍后会自动重试 · 3 条待同步');
    expect(syncFailureNotice('network', 2)).toBe('网络异常，稍后会自动重试 · 2 条待同步');
    expect(syncFailureNotice('server', 1)).toBe('同步服务暂时不可用，稍后会自动重试 · 1 条待同步');
    expect(syncOfflineNotice(0)).toBe('当前没有网络，联网后会自动同步');
    expect(syncOfflineNotice(4)).toBe('当前没有网络，联网后会自动同步 · 4 条待同步');
    expect(syncFailureNotice('missing', 1)).toContain('图片附件还没传完');
  });

  it('登录区说明：本机笔记仍在，重新登录后自动继续', () => {
    expect(syncExpiredStatus(0)).toBe(SYNC_COPY.syncAuthExpired);
    expect(syncExpiredStatus(2)).toBe('登录已失效 · 2 条待同步');
    expect(syncExpiredNotice(0)).toContain('本机笔记都还在');
    expect(syncExpiredNotice(2)).toContain('还有 2 条待同步');
    expect(syncExpiredNotice(2)).toContain('重新登录后会自动继续');
  });
});
