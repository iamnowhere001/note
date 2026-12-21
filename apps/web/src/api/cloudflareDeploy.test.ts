import { describe, expect, it } from 'vitest';
import { CF_TOKEN_URL } from './cloudflareDeploy.ts';

describe('路线 B 令牌创建页链接', () => {
  it('预填 Workers Scripts 编辑、D1 编辑、Account Settings 读取，且不需要 R2/绑卡', () => {
    const url = new URL(CF_TOKEN_URL);
    expect(url.origin + url.pathname).toBe('https://dash.cloudflare.com/profile/api-tokens');
    expect(url.searchParams.get('accountId')).toBe('*');
    expect(url.searchParams.get('zoneId')).toBe('all');
    expect(url.searchParams.get('name')).toBe('note-sync');
    expect(JSON.parse(url.searchParams.get('permissionGroupKeys') ?? '[]')).toEqual([
      { key: 'workers_scripts', type: 'edit' },
      { key: 'd1', type: 'edit' },
      { key: 'account_settings', type: 'read' },
    ]);
    expect(decodeURIComponent(CF_TOKEN_URL)).not.toMatch(/r2|workers_r2/i);
  });
});
