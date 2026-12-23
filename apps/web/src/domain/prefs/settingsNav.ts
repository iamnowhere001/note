/** 设置页分类导航（纯函数）：按运行环境与登录态收敛可见分类，并在当前分类失效时回退 */
export type SettingsSection =
  | 'general'
  | 'smart'
  | 'shortcuts'
  | 'network'
  | 'sync'
  | 'review'
  | 'transfer'
  | 'dedupe'
  | 'storage'
  | 'account'
  | 'changelog'
  | 'about';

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
    { key: 'prefs', items: ['general', 'smart', 'shortcuts', 'network'] },
    { key: 'cloud', items: ['sync', 'review'] },
    { key: 'data', items: loggedIn ? ['transfer', 'dedupe', 'storage', 'account'] : ['transfer', 'dedupe', 'storage'] },
    { key: 'info', items: ['changelog', 'about'] },
  ];
  return groups.filter((g) => g.items.length > 0);
}

export function resolveSettingsSection(current: SettingsSection, groups: SettingsNavGroup[]): SettingsSection {
  const all = settingsSectionOrder(groups);
  return all.includes(current) ? current : (all[0] ?? 'general');
}

/** 当前可见分类的线性顺序（左栏方向键导航与测试共用） */
export function settingsSectionOrder(groups: SettingsNavGroup[]): SettingsSection[] {
  return groups.flatMap((g) => g.items);
}

/** 在当前可见分类里按步长移动（循环）；当前分类不可见时回退到首个可见分类 */
export function stepSettingsSection(
  current: SettingsSection,
  groups: SettingsNavGroup[],
  delta: number,
): SettingsSection {
  const all = settingsSectionOrder(groups);
  if (all.length === 0) return current;
  const index = all.indexOf(current);
  if (index < 0) return all[0]!;
  const next = (index + delta + all.length) % all.length;
  return all[next]!;
}
const HASH_SECTION_IDS: readonly SettingsSection[] = [
  'general',
  'smart',
  'shortcuts',
  'network',
  'sync',
  'review',
  'transfer',
  'dedupe',
  'storage',
  'account',
  'changelog',
  'about',
];

/** 深链 `#/settings/<section>` → 设置分区（如「去设置 › 智能」落到 smart）；其它哈希返回 null */
export function settingsSectionFromHash(hash: string): SettingsSection | null {
  const clean = hash.replace(/^#/, '');
  if (!clean.startsWith('/settings/')) return null;
  const raw = clean.slice('/settings/'.length).split(/[/?#]/)[0] ?? '';
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return (HASH_SECTION_IDS as readonly string[]).includes(decoded) ? (decoded as SettingsSection) : null;
}
