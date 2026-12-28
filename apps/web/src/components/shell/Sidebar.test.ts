import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COPY } from '../../design/copy.ts';
import { Sidebar } from './Sidebar.tsx';

const noop = () => undefined;
const render = (syncHint: string) =>
  renderToStaticMarkup(
    createElement(Sidebar, {
      nav: 'all',
      activeTag: null,
      activeTopicId: null,
      topics: [],
      conflictCount: 0,
      stats: { total: 0, chars: 0, days: 0 },
      tagTree: [],
      heat: [],
      activeDate: null,
      activeCategory: null,
      categoryCounts: { untagged: 0, 'has-image': 0, 'has-link': 0 },
      open: false,
      syncing: false,
      syncDisabled: true,
      syncHint,
      statusText: '',
      statusError: false,
      onNavigate: noop,
      onSync: noop,
      onClose: noop,
      onSelectDate: noop,
      onTagAction: noop,
      onSortSave: noop,
      onTopicRename: () => ({ ok: true as const }),
      onTopicDelete: noop,
    }),
  );

describe('侧栏品牌行图标提示', () => {
  it('立即同步图标用墨色气泡提示原因，且不再叠加原生 title', () => {
    const html = render(COPY.localOnly);
    expect(html).toContain('<span class="side-tip-host"><button type="button"');
    expect(html).toContain(`aria-label="${COPY.syncNow}"`);
    expect(html).toContain(`<span class="side-tip" aria-hidden="true">${COPY.localOnly}</span>`);
    expect(html).not.toContain(`title="${COPY.localOnly}"`);
  });

  it('设置图标带与同步状态一致的悬停气泡', () => {
    const html = render(COPY.syncNow);
    expect(html).toContain('data-settings-trigger');
    expect(html).toContain(`<span class="side-tip" aria-hidden="true">${COPY.navSettings}</span>`);
    expect(html).toContain(`<span class="side-tip" aria-hidden="true">${COPY.syncNow}</span>`);
  });
});
