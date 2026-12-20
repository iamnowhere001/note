import { describe, expect, it } from 'vitest';
import { resolveSettingsSection, visibleSettingsSections } from './settingsNav.ts';

describe('设置页分类导航（按环境与登录态收敛）', () => {
  it('Web 未登录：显示通用/快捷键/同步/每日回顾/数据，不显示账号与安全', () => {
    const groups = visibleSettingsSections({ desktop: false, loggedIn: false });
    expect(groups.flatMap((g) => g.items)).toEqual(['general', 'shortcuts', 'sync', 'review', 'data']);
    expect(groups.map((g) => g.key)).toEqual(['prefs', 'cloud', 'data']);
  });

  it('Web 已登录：数据分组末尾追加账号与安全', () => {
    const groups = visibleSettingsSections({ desktop: false, loggedIn: true });
    expect(groups.flatMap((g) => g.items)).toEqual(['general', 'shortcuts', 'sync', 'review', 'data', 'account']);
  });

  it('桌面本地模式（未连接服务器）：同样显示同步分区，可连接自己的服务器；不显示账号与安全', () => {
    const groups = visibleSettingsSections({ desktop: true, loggedIn: false });
    expect(groups.flatMap((g) => g.items)).toEqual(['general', 'shortcuts', 'sync', 'review', 'data']);
  });

  it('桌面已连接服务器：显示账号与安全（与 Web 一致）', () => {
    const groups = visibleSettingsSections({ desktop: true, loggedIn: true });
    expect(groups.flatMap((g) => g.items)).toEqual(['general', 'shortcuts', 'sync', 'review', 'data', 'account']);
  });

  it('当前分类被隐藏（如退出登录后的账号与安全）时回退到首个可见分类', () => {
    const groups = visibleSettingsSections({ desktop: false, loggedIn: false });
    expect(resolveSettingsSection('account', groups)).toBe('general');
    expect(resolveSettingsSection('data', groups)).toBe('data');
    expect(resolveSettingsSection('general', [])).toBe('general');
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
});
