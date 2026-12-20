import { describe, expect, it } from 'vitest';
import { judgeUpdate } from './update.ts';

describe('检查更新的版本比较', () => {
  it('远端版本更高时提示有新版本', () => {
    expect(judgeUpdate('0.1.0', '0.2.0')).toBe('available');
    expect(judgeUpdate('0.9.0', '0.10.0')).toBe('available');
  });

  it('相同或远端更低（如服务器还没升级）都视为已是最新', () => {
    expect(judgeUpdate('0.1.0', '0.1.0')).toBe('latest');
    expect(judgeUpdate('0.2.0', '0.1.0')).toBe('latest');
  });
});