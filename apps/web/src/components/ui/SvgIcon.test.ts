import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { IconUndo } from '../docs/editor/EditorIcons.tsx';
import { PresetIcon } from './PresetIcon.tsx';

describe('共享 SVG 图标包装', () => {
  it('编辑器图标保留 16px 尺寸、全站统一 1.75 描边与 focusable=false', () => {
    const html = renderToStaticMarkup(createElement(IconUndo));
    expect(html).toContain('width="16"');
    expect(html).toContain('height="16"');
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('stroke-width="1.75"');
    expect(html).toContain('stroke-linecap="round"');
    expect(html).toContain('stroke-linejoin="round"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('focusable="false"');
  });

  it('预设图标保留 62% 尺寸、2 描边，且 SVG 自身不重复标记 aria-hidden', () => {
    const html = renderToStaticMarkup(createElement(PresetIcon, { icon: '📘' }));
    const svg = /<svg[^>]*>/.exec(html)?.[0] ?? '';
    expect(svg).toContain('width="62%"');
    expect(svg).toContain('height="62%"');
    expect(svg).toContain('stroke-width="2"');
    expect(svg).not.toContain('aria-hidden');
    expect(html).toContain('aria-hidden="true"');
  });
});
