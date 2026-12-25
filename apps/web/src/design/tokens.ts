/** 设计 token 的唯一 TS 副本（供测试校验对比度；CSS 在 styles.css）。v3.0 §4.1 */
export interface Palette {
  bg: string;
  surface: string;
  ink: string;
  inkMuted: string;
  line: string;
  lineStrong: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  highlight: string;
  danger: string;
}

export const LIGHT: Palette = {
  bg: '#FAF8F3',
  surface: '#FFFFFF',
  ink: '#241F19',
  inkMuted: '#756D61',
  line: '#E8E1D5',
  lineStrong: '#8E8372',
  accent: '#9C5E12',
  accentHover: '#7E4A0C',
  accentSoft: '#F4E6D0',
  highlight: '#F3D9AE',
  danger: '#B24A35',
};

export const DARK: Palette = {
  bg: '#141210',
  surface: '#1D1A16',
  ink: '#EEE9DF',
  inkMuted: '#A59B8B',
  line: '#2E2922',
  lineStrong: '#786D5E',
  accent: '#E6B566',
  accentHover: '#F0C680',
  accentSoft: '#33271A',
  highlight: '#5A431F',
  danger: '#E28B78',
};

/** 派生令牌（与 styles/tokens.css 对应）：校验 --panel 等衬底上的文字对比度 */
export const DERIVED_LIGHT = { panel: '#F4F0E8', inkMutedStrong: '#655D53', surface2: '#F6F2EA', diffAdd: '#2E6B3F', diffDel: '#A33325' };
export const DERIVED_DARK = { panel: '#191613', inkMutedStrong: '#B4AB9C', surface2: '#25211C', diffAdd: '#8FD3A1', diffDel: '#F0A090' };

/** 预设图标色块（M79-01，与 tokens.css 的 --icon-tone-* 一致）：浅深主题一致，白色图形需 ≥4.5:1 */
export const ICON_TONES = {
  blue: '#2F6FBF',
  green: '#2B8347',
  amber: '#A26515',
  coral: '#BF4D38',
  violet: '#7355B8',
  teal: '#1C7F86',
  rose: '#B3426F',
  slate: '#55606E',
} as const;

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 对比度；同时把颜色按不透明度混合到背景上（用于半透明色） */
export function contrastRatio(fg: string, bg: string, alpha = 1): number {
  const f = fg.replace('#', '');
  const b = bg.replace('#', '');
  const mix = (i: number) =>
    Math.round(parseInt(f.slice(i, i + 2), 16) * alpha + parseInt(b.slice(i, i + 2), 16) * (1 - alpha));
  const blended = `#${[0, 2, 4].map((i) => mix(i).toString(16).padStart(2, '0')).join('')}`;
  const l1 = relativeLuminance(blended);
  const l2 = relativeLuminance(bg);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}
