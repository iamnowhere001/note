/** 体验守卫 E-guard：暖金琥珀色板在浅色/深色下的对比度（WCAG AA / 非文本 3:1） */
import { describe, expect, it } from 'vitest';
import { DARK, DERIVED_DARK, DERIVED_LIGHT, LIGHT, contrastRatio, type Palette } from './tokens.ts';

function check(p: Palette, theme: string) {
  for (const bgName of ['bg', 'surface'] as const) {
    const bg = p[bgName];
    expect(contrastRatio(p.ink, bg), `${theme} ink on ${bgName}`).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(p.inkMuted, bg), `${theme} inkMuted on ${bgName}`).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.lineStrong, bg), `${theme} lineStrong on ${bgName}`).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(p.accent, bg), `${theme} accent on ${bgName}`).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.danger, bg), `${theme} danger on ${bgName}`).toBeGreaterThanOrEqual(4.5);
  }
}

describe('色板对比度守卫', () => {
  it('浅色主题全部达标', () => check(LIGHT, 'light'));
  it('深色主题全部达标', () => check(DARK, 'dark'));

  it('装饰线 --line 不用于控件边界（对比度 < 3:1 是预期）', () => {
    expect(contrastRatio(LIGHT.line, LIGHT.bg)).toBeLessThan(3);
    expect(contrastRatio(DARK.line, DARK.bg)).toBeLessThan(3);
  });

  it('派生强次要文字 --ink-muted-strong 在侧栏衬底 --panel 上达标（浅/深）', () => {
    expect(contrastRatio(DERIVED_LIGHT.inkMutedStrong, DERIVED_LIGHT.panel)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DERIVED_DARK.inkMutedStrong, DERIVED_DARK.panel)).toBeGreaterThanOrEqual(4.5);
  });

  it('设计文档中引用的近似对比度与实现一致（容差 ±0.15）', () => {
    expect(Math.abs(contrastRatio(LIGHT.accent, LIGHT.bg) - 4.9)).toBeLessThan(0.15);
    expect(Math.abs(contrastRatio(LIGHT.accent, LIGHT.surface) - 5.2)).toBeLessThan(0.15);
    expect(Math.abs(contrastRatio(DARK.accent, DARK.bg) - 9.9)).toBeLessThan(0.2);
    expect(Math.abs(contrastRatio(LIGHT.inkMuted, LIGHT.bg) - 4.8)).toBeLessThan(0.15);
    expect(Math.abs(contrastRatio(DARK.inkMuted, DARK.bg) - 6.8)).toBeLessThan(0.15);
    expect(Math.abs(contrastRatio(LIGHT.lineStrong, LIGHT.bg) - 3.5)).toBeLessThan(0.15);
    expect(Math.abs(contrastRatio(LIGHT.lineStrong, LIGHT.surface) - 3.7)).toBeLessThan(0.15);
    expect(Math.abs(contrastRatio(DARK.lineStrong, DARK.bg) - 3.7)).toBeLessThan(0.15);
    expect(Math.abs(contrastRatio(DARK.lineStrong, DARK.surface) - 3.4)).toBeLessThan(0.15);
  });
});
