import { describe, expect, it } from 'vitest';
import { connectionInfoText, desktopMerged } from './settingsCopy.ts';

describe('设置文案辅助', () => {
  it('连接信息文件只含地址、邮箱与协议，不含任何密钥/密码', () => {
    const text = connectionInfoText('https://note.example.workers.dev', 'owner@example.com', 1, '0.1.0');
    expect(text).toContain('https://note.example.workers.dev');
    expect(text).toContain('owner@example.com');
    expect(text).toContain('v1');
    expect(text).toContain('0.1.0');
    expect(text).not.toMatch(/token|password\s*[:=]/i);
  });

  it('首次带入卡片提示包含张数', () => {
    expect(desktopMerged(3)).toContain('3 张卡片');
  });
});