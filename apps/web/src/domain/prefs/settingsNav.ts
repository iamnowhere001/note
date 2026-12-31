/** 设置页分类导航（纯函数）：分类分组常量，并在当前分类失效时回退 */
export type SettingsSection =
  | 'general'
  | 'smart'
  | 'shortcuts'
  | 'network'
  | 'sync'
  | 'transfer'
  | 'dedupe'
  | 'storage'
  | 'trash'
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

/**
 * 当前 Web / 桌面、本地 / 已登录都显示同一套 4 组 11 区（设置按内容分支表达环境差异，不隐藏分类）。
 * `_opts` 保留给调用方与测试显式表达环境，不在本函数过滤；`settingsNav.test.ts` 锁定各环境一致。
 */
export function visibleSettingsSections(_opts: SettingsNavOptions): SettingsNavGroup[] {
  // 偏好（通用，含每日回顾 / 智能 / 快捷键）→ 同步与隐私 → 数据 → 更多（更新日志 / 关于）
  const groups: SettingsNavGroup[] = [
    { key: 'prefs', items: ['general', 'smart', 'shortcuts'] },
    { key: 'cloud', items: ['sync', 'network'] },
    { key: 'data', items: ['transfer', 'dedupe', 'storage', 'trash'] },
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
  'transfer',
  'dedupe',
  'storage',
  'trash',
  'changelog',
  'about',
];

/** 深链 `#/settings/<section>` → 设置分区（如「去设置 › 智能」落到 smart）；旧 `#/trash` 落到 trash；其它哈希返回 null */
export function settingsSectionFromHash(hash: string): SettingsSection | null {
  const clean = hash.replace(/^#/, '');
  // 旧深链兼容：回收站已并入设置 › 数据 › 回收站，#/trash 仍直接打开该分区
  if (clean === '/trash' || clean.startsWith('/trash/') || clean.startsWith('/trash?')) return 'trash';
  if (!clean.startsWith('/settings/')) return null;
  const raw = clean.slice('/settings/'.length).split(/[/?#]/)[0] ?? '';
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  // 旧深链兼容：#/settings/account（账号与安全已并入同步）→ sync；#/settings/review（每日回顾已并入通用）→ general
  if (decoded === 'account') return 'sync';
  if (decoded === 'review') return 'general';
  return (HASH_SECTION_IDS as readonly string[]).includes(decoded) ? (decoded as SettingsSection) : null;
}
