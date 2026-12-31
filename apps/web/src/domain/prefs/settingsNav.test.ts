import { describe, expect, it } from 'vitest';
import {
  resolveSettingsSection,
  settingsSectionFromHash,
  settingsSectionOrder,
  stepSettingsSection,
  visibleSettingsSections,
} from './settingsNav.ts';

describe('设置页分类导航（按环境与登录态收敛）', () => {
  it('Web 未登录：偏好 / 同步与隐私 / 数据 / 更多 四组，每日回顾并入通用不再单独成项，网络与隐私跟在同步之后', () => {
    const groups = visibleSettingsSections({ desktop: false, loggedIn: false });
    expect(groups.flatMap((g) => g.items)).toEqual([
      'general',
      'smart',
      'shortcuts',
      'sync',
      'network',
      'transfer',
      'dedupe',
      'storage',
      'trash',
      'changelog',
      'about',
    ]);
    expect(groups.map((g) => g.key)).toEqual(['prefs', 'cloud', 'data', 'info']);
    expect(groups.find((g) => g.key === 'prefs')?.items).toEqual(['general', 'smart', 'shortcuts']);
    expect(groups.find((g) => g.key === 'cloud')?.items).toEqual(['sync', 'network']);
    expect(groups.find((g) => g.key === 'data')?.items).toEqual(['transfer', 'dedupe', 'storage', 'trash']);
  });

  it('Web 已登录：分类与未登录一致（账号与安全已并入同步，不再单独成项）', () => {
    const groups = visibleSettingsSections({ desktop: false, loggedIn: true });
    expect(groups.flatMap((g) => g.items)).toEqual([
      'general',
      'smart',
      'shortcuts',
      'sync',
      'network',
      'transfer',
      'dedupe',
      'storage',
      'trash',
      'changelog',
      'about',
    ]);
    expect(groups.find((g) => g.key === 'cloud')?.items).toEqual(['sync', 'network']);
  });

  it('桌面本地模式（未连接服务器）：同样显示同步与信息分区', () => {
    const groups = visibleSettingsSections({ desktop: true, loggedIn: false });
    expect(groups.flatMap((g) => g.items)).toEqual([
      'general',
      'smart',
      'shortcuts',
      'sync',
      'network',
      'transfer',
      'dedupe',
      'storage',
      'trash',
      'changelog',
      'about',
    ]);
  });

  it('桌面已连接服务器：分类与 Web 一致', () => {
    const groups = visibleSettingsSections({ desktop: true, loggedIn: true });
    expect(groups.flatMap((g) => g.items)).toEqual([
      'general',
      'smart',
      'shortcuts',
      'sync',
      'network',
      'transfer',
      'dedupe',
      'storage',
      'trash',
      'changelog',
      'about',
    ]);
  });

  it('当前分类不在可见列表时回退到首个可见分类', () => {
    const groups = visibleSettingsSections({ desktop: false, loggedIn: false });
    expect(resolveSettingsSection('sync', groups)).toBe('sync');
    expect(resolveSettingsSection('transfer', groups)).toBe('transfer');
    expect(resolveSettingsSection('dedupe', groups)).toBe('dedupe');
    expect(resolveSettingsSection('storage', groups)).toBe('storage');
    expect(resolveSettingsSection('trash', groups)).toBe('trash');
    expect(resolveSettingsSection('general', [])).toBe('general');
  });

  it('更新日志与关于在所有环境都显示，排在设置最后', () => {
    for (const opts of [
      { desktop: false, loggedIn: false },
      { desktop: true, loggedIn: true },
    ]) {
      const groups = visibleSettingsSections(opts);
      expect(groups[groups.length - 1]).toEqual({ key: 'info', items: ['changelog', 'about'] });
    }
  });

  it('每个分组都非空', () => {
    for (const opts of [
      { desktop: false, loggedIn: false },
      { desktop: false, loggedIn: true },
      { desktop: true, loggedIn: false },
    ]) {
      for (const group of visibleSettingsSections(opts)) expect(group.items.length).toBeGreaterThan(0);
    }
  });

  it('方向键在可见分类间循环移动，隐藏分类不参与；当前分类隐藏时落到首个可见项', () => {
    const groups = visibleSettingsSections({ desktop: false, loggedIn: false });
    expect(settingsSectionOrder(groups)).toEqual([
      'general',
      'smart',
      'shortcuts',
      'sync',
      'network',
      'transfer',
      'dedupe',
      'storage',
      'trash',
      'changelog',
      'about',
    ]);
    expect(stepSettingsSection('general', groups, 1)).toBe('smart');
    expect(stepSettingsSection('smart', groups, 1)).toBe('shortcuts');
    expect(stepSettingsSection('about', groups, 1)).toBe('general');
    expect(stepSettingsSection('general', groups, -1)).toBe('about');
    expect(stepSettingsSection('shortcuts', groups, 1)).toBe('sync');
    expect(stepSettingsSection('sync', groups, 1)).toBe('network');
    expect(stepSettingsSection('network', groups, 1)).toBe('transfer');
    expect(stepSettingsSection('transfer', groups, 1)).toBe('dedupe');
    expect(stepSettingsSection('dedupe', groups, 1)).toBe('storage');
    expect(stepSettingsSection('storage', groups, 1)).toBe('trash');
    expect(stepSettingsSection('trash', groups, 1)).toBe('changelog');
    expect(stepSettingsSection('general', [], 1)).toBe('general');
  });

  it('深链 #/settings/<section> 解析到对应分区；未知分区或其它哈希返回 null', () => {
    expect(settingsSectionFromHash('#/settings/smart')).toBe('smart');
    expect(settingsSectionFromHash('/settings/network?from=annot')).toBe('network');
    expect(settingsSectionFromHash('#/settings')).toBeNull();
    expect(settingsSectionFromHash('#/settings/unknown')).toBeNull();
    expect(settingsSectionFromHash('#/settings/account')).toBe('sync');
    expect(settingsSectionFromHash('#/settings/review')).toBe('general');
    expect(settingsSectionFromHash('#/settings/trash')).toBe('trash');
    // 旧深链：#/trash 并入设置 › 数据 › 回收站
    expect(settingsSectionFromHash('#/trash')).toBe('trash');
    expect(settingsSectionFromHash('/trash?from=home')).toBe('trash');
    expect(settingsSectionFromHash('#/all')).toBeNull();
    expect(settingsSectionFromHash('')).toBeNull();
  });
});
