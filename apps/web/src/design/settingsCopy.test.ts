import { describe, expect, it } from 'vitest';
import {
  compareVersions,
  connectionInfoText,
  desktopMerged,
  isServerOutdated,
  reviewScopeMissingTag,
  syncRevokeCurrentConfirm,
} from './settingsCopy.ts';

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

  it('版本号按数字段比较（0.10.0 > 0.9.0），服务端落后时提示过旧', () => {
    expect(compareVersions('0.10.0', '0.9.0')).toBe(1);
    expect(compareVersions('0.1.0', '0.1.0')).toBe(0);
    expect(compareVersions('0.0.9', '0.1.0')).toBe(-1);
    expect(isServerOutdated('0.1.0', '0.2.0')).toBe(true);
    expect(isServerOutdated('0.2.0', '0.2.0')).toBe(false);
    expect(isServerOutdated(undefined, '0.2.0')).toBe(false);
  });

  it('撤销当前设备的确认文案提示会退出登录', () => {
    const confirm = syncRevokeCurrentConfirm('Mac 桌面端');
    expect(confirm).toContain('Mac 桌面端');
    expect(confirm).toContain('退出登录');
  });

  it('回顾范围标签已不存在时仍保留选项并明确标注', () => {
    expect(reviewScopeMissingTag('读书/认知')).toBe('#读书/认知（标签已不存在）');
  });
});