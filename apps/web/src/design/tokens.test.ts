/** 体验守卫 E-guard：暖金琥珀色板在浅色/深色下的对比度（WCAG AA / 非文本 3:1） */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DARK, DERIVED_DARK, DERIVED_LIGHT, ICON_TONES, LIGHT, contrastRatio, type Palette } from './tokens.ts';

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

describe('预设图标色块（M79-01）', () => {
  const css = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');

  it('白色图形在全部色块上 ≥4.5:1，且 tokens.css 定义了同名变量', () => {
    for (const [tone, hex] of Object.entries(ICON_TONES)) {
      expect(contrastRatio('#FFFFFF', hex), `white on ${tone}`).toBeGreaterThanOrEqual(4.5);
      expect(css.toLowerCase(), `--icon-tone-${tone}`).toContain(`--icon-tone-${tone}: ${hex.toLowerCase()};`);
    }
  });
});

describe('尺度令牌与 styles/tokens.css 同步', () => {
  const css = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');

  it('间距 / 圆角 / 字号 / 控件高度 / 焦点 / 层级令牌均已定义', () => {
    const required = [
      '--space-1',
      '--space-4',
      '--space-12',
      '--radius-tiny',
      '--radius-control',
      '--radius-card',
      '--radius-panel',
      '--radius-pill',
      '--text-xs',
      '--text-body',
      '--text-h1',
      '--control-sm',
      '--control-md',
      '--control-touch',
      '--focus-ring',
      '--opacity-disabled',
      '--z-overlay',
    ];
    for (const name of required) expect(css, name).toContain(`${name}:`);
  });
});

describe('文档阅读令牌（M67-01）', () => {
  const css = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');

  it('角色字号与代码高亮令牌已定义', () => {
    for (const name of [
      '--docs-title-size',
      '--docs-h2',
      '--docs-h3',
      '--docs-h4',
      '--code-bg',
      '--code-keyword',
      '--code-string',
      '--code-comment',
      '--code-number',
      '--code-title',
      '--docs-dim',
      '--diff-add',
      '--diff-del',
    ]) {
      expect(css, name).toContain(`${name}:`);
    }
  });

  it('代码高亮文字色在代码底色上 ≥4.5:1（浅/深）', () => {
    for (const [theme, p, surface2] of [
      ['light', LIGHT, DERIVED_LIGHT.surface2],
      ['dark', DARK, DERIVED_DARK.surface2],
    ] as const) {
      expect(contrastRatio(p.accent, surface2), `${theme} keyword`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.accentHover, surface2), `${theme} string`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.inkMuted, surface2), `${theme} comment`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.danger, surface2), `${theme} number`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.ink, surface2), `${theme} title`).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(DERIVED_LIGHT.inkMutedStrong, DERIVED_LIGHT.surface2), `${theme} meta-light`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(DERIVED_DARK.inkMutedStrong, DERIVED_DARK.surface2), `${theme} meta-dark`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('历史差异令牌 --diff-add / --diff-del 在纸面/底色上 ≥4.5:1（浅/深）', () => {
    expect(contrastRatio(DERIVED_LIGHT.diffAdd, LIGHT.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DERIVED_LIGHT.diffAdd, LIGHT.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DERIVED_LIGHT.diffDel, LIGHT.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DERIVED_LIGHT.diffDel, LIGHT.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DERIVED_DARK.diffAdd, DARK.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DERIVED_DARK.diffAdd, DARK.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DERIVED_DARK.diffDel, DARK.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DERIVED_DARK.diffDel, DARK.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('段落聚焦弱色 --docs-dim 在纸面/底色上 ≥4.5:1（浅/深）', () => {
    expect(contrastRatio(DERIVED_LIGHT.inkMutedStrong, LIGHT.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DERIVED_LIGHT.inkMutedStrong, LIGHT.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DERIVED_DARK.inkMutedStrong, DARK.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DERIVED_DARK.inkMutedStrong, DARK.bg)).toBeGreaterThanOrEqual(4.5);
  });
});
