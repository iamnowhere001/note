import { describe, expect, it } from 'vitest';
import { deviceKindOf } from '../domain/prefs/deviceOrder.ts';
import { aboutVersionLabel, deviceMetaLabel, devicePlatformLabel, SETTINGS_COPY } from './settingsCopy.ts';
import { PLATFORM_COPY } from './platformCopy.ts';

describe('Android 设备与平台文案（M185-03）', () => {
  it('关于页版本在 Android 显示「Android 客户端 · vX」，桌面与网页保持「版本 X」', () => {
    expect(aboutVersionLabel('0.2.3', 'android')).toBe('Android 客户端 · v0.2.3');
    expect(aboutVersionLabel('0.2.3', 'macos')).toBe('版本 0.2.3');
    expect(aboutVersionLabel('0.2.3')).toBe('版本 0.2.3');
  });

  it('android 平台归 phone 组，设备列表中文「手机端」且设备名已含「手机」时不重复平台名', () => {
    expect(deviceKindOf('android')).toBe('phone');
    expect(devicePlatformLabel('android')).toBe('手机端');
    expect(deviceMetaLabel('Android 手机', 'android', '最近活跃：刚刚')).toBe('最近活跃：刚刚');
    expect(deviceMetaLabel('小米手机', 'android', '刚刚')).toBe('刚刚');
    expect(deviceMetaLabel('某设备', 'android', '刚刚')).toBe('手机端 · 刚刚');
  });

  it('本地模式与存储页按 Android 取手机文案（不写「电脑 / 桌面客户端」）', () => {
    expect(SETTINGS_COPY.railAndroidTitle).toBe('手机本地模式');
    expect(SETTINGS_COPY.railAndroidDesc).toBe('数据只保存在这台手机上。');
    expect(PLATFORM_COPY.storageUsageHintAndroid).toContain('这台手机');
    expect(PLATFORM_COPY.storageUsageHintAndroid).not.toContain('客户端');
    expect(PLATFORM_COPY.storageUsageUnknownAndroid).toContain('手机端');
  });
});
