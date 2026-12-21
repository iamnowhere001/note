import { describe, expect, it } from 'vitest';
import {
  cloudBackupCountLabel,
  compareVersions,
  connectionInfoText,
  desktopMerged,
  devicePlatformLabel,
  deviceSeenLabel,
  formatLatencyMs,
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

  it('设备最近活跃与平台文案：从未活跃单独说明，平台按中文展示', () => {
    const now = 10_000_000;
    expect(deviceSeenLabel(null, now)).toBe('尚未活跃');
    expect(deviceSeenLabel(now - 20_000, now)).toBe('最近活跃：刚刚');
    expect(deviceSeenLabel(now - 5 * 60_000, now)).toBe('最近活跃：5 分钟前');
    expect(devicePlatformLabel('desktop')).toBe('桌面端');
    expect(devicePlatformLabel('web')).toBe('网页端');
    expect(devicePlatformLabel('custom')).toBe('custom');
  });

  it('备份份数只在多于一份时追加，延迟按毫秒/秒格式化', () => {
    expect(cloudBackupCountLabel(0)).toBe('');
    expect(cloudBackupCountLabel(1)).toBe('');
    expect(cloudBackupCountLabel(3)).toBe(' · 共 3 份');
    expect(formatLatencyMs(0)).toBe('1 ms');
    expect(formatLatencyMs(42.4)).toBe('42 ms');
    expect(formatLatencyMs(1250)).toBe('1.3 s');
    expect(formatLatencyMs(Number.NaN)).toBe('');
  });
});