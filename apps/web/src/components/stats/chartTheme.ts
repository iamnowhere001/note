/** 图表主题：从 CSS 令牌读取颜色与字体，随明暗主题变化更新；不保留裸色值。 */
import { useEffect, useState } from 'react';
import { DARK, DERIVED_DARK, DERIVED_LIGHT, LIGHT } from '../../design/tokens.ts';

export interface ChartPalette {
  accent: string;
  accentHover: string;
  accentSoft: string;
  ink: string;
  inkMuted: string;
  line: string;
  lineStrong: string;
  surface: string;
  panel: string;
  highlight: string;
  fontSans: string;
  fontDisplay: string;
}

const FALLBACK: Record<'light' | 'dark', ChartPalette> = {
  light: {
    accent: LIGHT.accent,
    accentHover: LIGHT.accentHover,
    accentSoft: LIGHT.accentSoft,
    ink: LIGHT.ink,
    inkMuted: LIGHT.inkMuted,
    line: LIGHT.line,
    lineStrong: LIGHT.lineStrong,
    surface: LIGHT.surface,
    panel: DERIVED_LIGHT.panel,
    highlight: LIGHT.highlight,
    fontSans: "'PingFang SC', 'Noto Sans SC', system-ui, sans-serif",
    fontDisplay: "'Noto Serif SC', 'Songti SC', Georgia, serif",
  },
  dark: {
    accent: DARK.accent,
    accentHover: DARK.accentHover,
    accentSoft: DARK.accentSoft,
    ink: DARK.ink,
    inkMuted: DARK.inkMuted,
    line: DARK.line,
    lineStrong: DARK.lineStrong,
    surface: DARK.surface,
    panel: DERIVED_DARK.panel,
    highlight: DARK.highlight,
    fontSans: "'PingFang SC', 'Noto Sans SC', system-ui, sans-serif",
    fontDisplay: "'Noto Serif SC', 'Songti SC', Georgia, serif",
  },
};

function prefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function fallbackPalette(): ChartPalette {
  if (typeof document !== 'undefined') {
    const forced = document.documentElement.dataset.theme;
    if (forced === 'light') return FALLBACK.light;
    if (forced === 'dark') return FALLBACK.dark;
  }
  return prefersDark() ? FALLBACK.dark : FALLBACK.light;
}

function readPalette(): ChartPalette {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return fallbackPalette();
  const base = fallbackPalette();
  const style = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    accent: pick('--accent', base.accent),
    accentHover: pick('--accent-hover', base.accentHover),
    accentSoft: pick('--accent-soft', base.accentSoft),
    ink: pick('--ink', base.ink),
    inkMuted: pick('--ink-muted', base.inkMuted),
    line: pick('--line', base.line),
    lineStrong: pick('--line-strong', base.lineStrong),
    surface: pick('--surface', base.surface),
    panel: pick('--panel', base.panel),
    highlight: pick('--highlight', base.highlight),
    fontSans: pick('--font-sans', base.fontSans),
    fontDisplay: pick('--font-display', base.fontDisplay),
  };
}

/** 订阅主题切换（data-theme 属性或系统配色变化），返回最新令牌色 */
export function useChartPalette(): ChartPalette {
  const [palette, setPalette] = useState<ChartPalette>(() => readPalette());
  useEffect(() => {
    const update = () => setPalette(readPalette());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style', 'class'] });
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    media?.addEventListener?.('change', update);
    return () => {
      observer.disconnect();
      media?.removeEventListener?.('change', update);
    };
  }, []);
  return palette;
}

/** 把令牌色转成带透明度的 rgba；无法解析时原样返回 */
export function alpha(color: string, opacity: number): string {
  const c = color.trim();
  const hex = c.startsWith('#') ? c.slice(1) : '';
  if (hex.length === 3 || hex.length === 6) {
    const full = hex.length === 3 ? hex.split('').map((ch) => ch + ch).join('') : hex;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    if ([r, g, b].every((v) => Number.isFinite(v))) return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }
  const m = c.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const parts = m[1]!.split(',').map((p) => p.trim());
    return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${opacity})`;
  }
  return c;
}
