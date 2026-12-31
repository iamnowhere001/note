import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COPY } from '../../design/copy.ts';
import { Sidebar } from './Sidebar.tsx';
import type { NavKey } from '../../app/router.ts';

const noop = () => undefined;
const render = (syncHint: string, nav: NavKey = 'all') =>
  renderToStaticMarkup(
    createElement(Sidebar, {
      nav,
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

describe('侧栏主导航四组（ADR-0065）', () => {
  it('按 记录 / 回看 / 书写 / 思考 四组渲染，分组标题默认展开且可折叠', () => {
    const html = render('');
    const labels = [...html.matchAll(/class="nav-group-label">([^<]+)</g)].map((m) => m[1]);
    expect(labels).toEqual([COPY.navGroupRecord, COPY.navGroupRecall, COPY.navGroupWrite, COPY.navGroupThink]);
    expect(html.match(/class="nav-group-toggle"/g)).toHaveLength(4);
    expect(html).not.toContain('aria-expanded="false"');
    expect(html).not.toContain('nav-group-dot');
    expect(html).toContain('aria-label="主导航"');
  });

  it('组内顺序：全部笔记（记录）→ 五个回看页（回看）→ 知识库（书写）→ 思维工具（思考）', () => {
    const html = render('');
    const navHtml = html.slice(html.indexOf('aria-label="主导航"'));
    const order = [
      COPY.navAll,
      COPY.navReview,
      COPY.navWeekly,
      COPY.navRandom,
      COPY.navCognitiveMap,
      COPY.navStats,
      '知识库',
      COPY.navLearn,
    ];
    const positions = order.map((label) => navHtml.indexOf(`>${label}<`));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    // 回收站已并入设置 › 数据，不再占侧栏入口
    expect(html).not.toContain(`>${COPY.navTrash}<`);
  });

  it('当前页所在组标为 is-current（决定折叠时的金点与标题色）', () => {
    const record = render('', 'all');
    expect(record).toMatch(
      /class="nav-group is-current"><button[^>]*aria-expanded="true"[^>]*><span class="nav-group-label">记录</,
    );
    const recall = render('', 'weekly');
    expect(recall).toMatch(
      /class="nav-group is-current"><button[^>]*aria-expanded="true"[^>]*><span class="nav-group-label">回看</,
    );
    expect(recall).toContain(`aria-current="page" class="nav-item is-active">`);
  });
  it('回看五个入口各自只高亮当前路由，离开回看页不再高亮', () => {
    const active: Array<[NavKey, string]> = [
      ['review', COPY.navReview],
      ['weekly', COPY.navWeekly],
      ['random', COPY.navRandom],
      ['map', COPY.navCognitiveMap],
      ['stats', COPY.navStats],
    ];
    for (const [view, label] of active) {
      const html = render('', view);
      expect(html.match(/aria-current="page"/g)).toHaveLength(1);
      expect(html).toMatch(new RegExp(`aria-current="page" class="nav-item is-active">[\\s\\S]*?${label}<`));
    }
    const docs = render('', 'docs');
    expect(docs).not.toMatch(/aria-current="page" class="nav-item is-active">[\s\S]*?每日回顾</);
    expect(docs).toMatch(/aria-current="page" class="nav-item is-active">[\s\S]*?知识库</);
  });
});
