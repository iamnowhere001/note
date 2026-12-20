/** 设置页分类导航（纯函数）：按运行环境与登录态收敛可见分类，并在当前分类失效时回退 */
export type SettingsSection = 'general' | 'shortcuts' | 'sync' | 'review' | 'data' | 'account' | 'changelog' | 'about';

export interface SettingsNavGroup {
  key: 'prefs' | 'cloud' | 'data' | 'info';
  items: SettingsSection[];
}

export interface SettingsNavOptions {
  desktop: boolean;
  loggedIn: boolean;
}

export function visibleSettingsSections({ loggedIn }: SettingsNavOptions): SettingsNavGroup[] {
  const groups: SettingsNavGroup[] = [
    { key: 'prefs', items: ['general', 'shortcuts'] },
    { key: 'cloud', items: ['sync', 'review'] },
    { key: 'data', items: loggedIn ? ['data', 'account'] : ['data'] },
    { key: 'info', items: ['changelog', 'about'] },
  ];
  return groups.filter((g) => g.items.length > 0);
}

export function resolveSettingsSection(current: SettingsSection, groups: SettingsNavGroup[]): SettingsSection {
  const all = groups.flatMap((g) => g.items);
  return all.includes(current) ? current : (all[0] ?? 'general');
}
