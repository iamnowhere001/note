import { describe, expect, it } from 'vitest';
import { resolveSettingsSection, settingsSectionOrder, stepSettingsSection, visibleSettingsSections } from './settingsNav.ts';

describe('设置页分类导航（按环境与登录态收敛）', () => {
  it('Web 未登录：显示通用/快捷键/同步/每日回顾/数据/更新日志/关于，不显示账号与安全', () => {
    const groups = visibleSettingsSections({ desktop: false, loggedIn: false });
    expect(groups.flatMap((g) => g.items)).toEqual(['general', 'shortcuts', 'sync', 'review', 'data', 'changelog', 'about']);
    expect(groups.map((g) => g.key)).toEqual(['prefs', 'cloud', 'data', 'info']);
  });

  it('Web 已登录：数据分组末尾追加账号与安全，信息分组保留在最后', () => {
    const groups = visibleSettingsSections({ desktop: false, loggedIn: true });
    expect(groups.flatMap((g) => g.items)).toEqual(['general', 'shortcuts', 'sync', 'review', 'data', 'account', 'changelog', 'about']);
  });

  it('桌面本地模式（未连接服务器）：同样显示同步与信息分区；不显示账号与安全', () => {
    const groups = visibleSettingsSections({ desktop: true, loggedIn: false });
    expect(groups.flatMap((g) => g.items)).toEqual(['general', 'shortcuts', 'sync', 'review', 'data', 'changelog', 'about']);
  });

  it('桌面已连接服务器：显示账号与安全与信息分区（与 Web 一致）', () => {
    const groups = visibleSettingsSections({ desktop: true, loggedIn: true });
    expect(groups.flatMap((g) => g.items)).toEqual(['general', 'shortcuts', 'sync', 'review', 'data', 'account', 'changelog', 'about']);
  });

  it('当前分类被隐藏（如退出登录后的账号与安全）时回退到首个可见分类', () => {
    const groups = visibleSettingsSections({ desktop: false, loggedIn: false });
    expect(resolveSettingsSection('account', groups)).toBe('general');
    expect(resolveSettingsSection('data', groups)).toBe('data');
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
    expect(settingsSectionOrder(groups)).toEqual(['general', 'shortcuts', 'sync', 'review', 'data', 'changelog', 'about']);
    expect(stepSettingsSection('general', groups, 1)).toBe('shortcuts');
    expect(stepSettingsSection('about', groups, 1)).toBe('general');
    expect(stepSettingsSection('general', groups, -1)).toBe('about');
    expect(stepSettingsSection('data', groups, 1)).toBe('changelog');
    expect(stepSettingsSection('account', groups, 1)).toBe('general');
    expect(stepSettingsSection('general', [], 1)).toBe('general');
  });
});
