/** 阅读字体偏好（设备本地，localStorage）：字体族 / 正文字号 / 正文行高，映射为根元素 CSS 变量 */
export const FONT_FAMILIES = ['sans', 'serif', 'kai', 'fangsong', 'round', 'hei', 'wenkai'] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

export const FONT_SIZES = [13, 14, 15, 16, 17, 18] as const;
export type FontSize = (typeof FONT_SIZES)[number];

export const FONT_LEADINGS = ['snug', 'default', 'loose'] as const;
export type FontLeading = (typeof FONT_LEADINGS)[number];

export interface FontPrefs {
  family: FontFamily;
  size: FontSize;
  leading: FontLeading;
}

export const DEFAULT_FONT_PREFS: FontPrefs = { family: 'sans', size: 14, leading: 'default' };

export const FONT_STACKS: Record<FontFamily, string> = {
  sans: 'var(--font-sans)',
  serif: 'var(--font-display)',
  kai: "'Kaiti SC', 'STKaiti', 'KaiTi', '楷体', 'LXGW WenKai', '霞鹜文楷', var(--font-display)",
  fangsong: "'FangSong', 'STFangsong', 'FangSong_GB2312', '仿宋', '仿宋_GB2312', var(--font-display)",
  round: "'Yuanti SC', 'YouYuan', '幼圆', 'PingFang SC', var(--font-sans)",
  hei: "'Heiti SC', 'SimHei', '黑体', 'Microsoft YaHei', '微软雅黑', var(--font-sans)",
  wenkai: "'LXGW WenKai', '霞鹜文楷', 'LXGW WenKai Screen', '霞鹜文楷 Screen', 'Kaiti SC', 'STKaiti', 'KaiTi', '楷体', var(--font-display)",
};

export const FONT_LEADING_VALUES: Record<FontLeading, string> = {
  snug: '1.65',
  default: '1.85',
  loose: '2.1',
};

export interface FontStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface FontRoot {
  style: { setProperty(name: string, value: string): void };
}

const PREFS_KEY = 'note.font.prefs';

function defaultStorage(): FontStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function normalizeFontPrefs(raw: unknown): FontPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_FONT_PREFS };
  const obj = raw as Record<string, unknown>;
  const family = FONT_FAMILIES.includes(obj.family as FontFamily)
    ? (obj.family as FontFamily)
    : DEFAULT_FONT_PREFS.family;
  const size = FONT_SIZES.includes(obj.size as FontSize) ? (obj.size as FontSize) : DEFAULT_FONT_PREFS.size;
  const leading = FONT_LEADINGS.includes(obj.leading as FontLeading)
    ? (obj.leading as FontLeading)
    : DEFAULT_FONT_PREFS.leading;
  return { family, size, leading };
}

export function readFontPrefs(storage: FontStorage | null = defaultStorage()): FontPrefs {
  if (!storage) return { ...DEFAULT_FONT_PREFS };
  try {
    const raw = storage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_FONT_PREFS };
    return normalizeFontPrefs(JSON.parse(raw) as unknown);
  } catch {
    return { ...DEFAULT_FONT_PREFS };
  }
}

export function writeFontPrefs(prefs: FontPrefs, storage: FontStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(PREFS_KEY, JSON.stringify(normalizeFontPrefs(prefs)));
  } catch {
    // 配额不足或隐私模式：仅本次会话生效
  }
}

/** 把偏好写入根元素 CSS 变量：正文（.memo-body / .memo-edit）与设置页预览共同消费 */
export function applyFontPrefs(prefs: FontPrefs, root: FontRoot): void {
  const p = normalizeFontPrefs(prefs);
  root.style.setProperty('--reading-font', FONT_STACKS[p.family]);
  root.style.setProperty('--reading-size', `${p.size}px`);
  root.style.setProperty('--reading-leading', FONT_LEADING_VALUES[p.leading]);
}
