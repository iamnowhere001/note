import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EditorView } from '@milkdown/kit/prose/view';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { computeSelectionBar, SELECTION_BAR_HALF, SELECTION_STYLE_OPTIONS } from './selectionBar.ts';
import { focusInSelectionChrome } from './useSelectionBar.ts';

describe('选区浮条文本样式与定位（M88-02 / M93-01）', () => {
  it('样式下拉含正文、H1–H5 与有序 / 无序 / 任务 / 代码块 / 引用，取值与块菜单面板同源且文案来自 docsCopy', () => {
    expect(SELECTION_STYLE_OPTIONS).toEqual([
      { value: 'paragraph', label: DOCS_COPY.docsToolbarParagraph },
      { value: 'h1', label: DOCS_COPY.docsSlashHeading1 },
      { value: 'h2', label: DOCS_COPY.docsSlashHeading2 },
      { value: 'h3', label: DOCS_COPY.docsSlashHeading3 },
      { value: 'h4', label: DOCS_COPY.docsSlashHeading4 },
      { value: 'h5', label: DOCS_COPY.docsSlashHeading5 },
      { value: 'ordered', label: DOCS_COPY.docsSlashOrderedList },
      { value: 'bullet', label: DOCS_COPY.docsSlashBulletList },
      { value: 'task', label: DOCS_COPY.docsTaskList },
      { value: 'code', label: DOCS_COPY.docsSlashCodeBlock },
      { value: 'quote', label: DOCS_COPY.docsSlashQuote },
    ]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('窄屏 390 下把浮条 x 夹在视口内不溢出，空选区返回 null', () => {
    vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844 });
    const view = {
      state: {
        selection: { from: 0, to: 1, empty: false },
        doc: { resolve: () => ({ parent: { type: { name: 'paragraph' } } }) },
      },
      coordsAtPos: () => ({ left: 4, top: 120, bottom: 144, right: 8 }),
    } as unknown as EditorView;
    const pos = computeSelectionBar(view, { from: 0, to: 1, empty: false }, false);
    expect(pos).not.toBeNull();
    expect(pos!.x).toBeGreaterThanOrEqual(SELECTION_BAR_HALF);
    expect(pos!.x + SELECTION_BAR_HALF).toBeLessThanOrEqual(390);
    expect(computeSelectionBar(view, { from: 0, to: 1, empty: true }, false)).toBeNull();
  });

  it('焦点在正文、浮条、样式菜单或配色面板内视为仍在选区交互，其余视为离开', () => {
    const insideChrome = { closest: (sel: string) => (sel.includes('.docs-color-panel') ? {} : null) };
    vi.stubGlobal('document', { activeElement: insideChrome });
    expect(focusInSelectionChrome()).toBe(true);
    vi.stubGlobal('document', { activeElement: { closest: () => null } });
    expect(focusInSelectionChrome()).toBe(false);
    vi.stubGlobal('document', { activeElement: null });
    expect(focusInSelectionChrome()).toBe(false);
  });
});
