import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import type { LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { DocsKbCard, kbFreshnessLabel } from './DocsKbCard.tsx';

function makeKb(over: Partial<LocalKb> = {}): LocalKb {
  return {
    id: 'kb1',
    title: '增援未来',
    description: '',
    icon: null,
    sortOrder: 1024,
    pinned: false,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    serverRev: 1,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
    ...over,
  };
}

function renderCard(kb: LocalKb, summary: { docCount: number; updatedAt: number | null; latestDocId: string | null; latestTitle: string | null }) {
  return renderToStaticMarkup(
    createElement(DocsKbCard, {
      kb,
      summary,
      viewMode: 'grid',
      canMoveUp: true,
      canMoveDown: true,
      confirming: false,
      dragging: false,
      dropTarget: false,
      onOpen: () => {},
      onEdit: () => {},
      onAskDelete: () => {},
      onCancelDelete: () => {},
      onConfirmDelete: () => {},
      onTogglePin: () => {},
      onMove: () => {},
      onDragStart: () => {},
      onDragEnter: () => {},
      onDragEnd: () => {},
      onDrop: () => {},
    }),
  );
}

describe('知识库总览卡片（M91-01）', () => {
  it('非空卡片给出描述、最近文档线索与相对时间，空标题回退未命名', () => {
    const now = Date.now();
    const html = renderCard(makeKb({ description: '给未来的自己更多选择' }), {
      docCount: 13,
      updatedAt: now - 3 * 60_000,
      latestDocId: 'd1',
      latestTitle: '  生活黑客：系统化生存及其反对者  ',
    });
    expect(html).toContain('给未来的自己更多选择');
    expect(html).toContain('生活黑客：系统化生存及其反对者');
    expect(html).toContain(DOCS_COPY.docsKbDocCount(13));
    expect(html).toContain('3 分钟前');
    expect(html).toContain('title="最近更新 ');
    expect(html).not.toContain('还没有更新');

    const untitled = renderCard(makeKb(), { docCount: 1, updatedAt: now, latestDocId: 'd2', latestTitle: '   ' });
    expect(untitled).toContain(DOCS_COPY.docsUnnamed);
  });

  it('空库卡片给下一步提示而不堆砌否定元信息，置顶角标仅在置顶时出现', () => {
    const html = renderCard(makeKb(), { docCount: 0, updatedAt: null, latestDocId: null, latestTitle: null });
    expect(html).toContain(DOCS_COPY.docsKbFirstDocHint);
    expect(html).not.toContain('docs-kb-card-latest');
    expect(html).not.toContain(DOCS_COPY.docsPinnedBadge);
    const pinned = renderCard(makeKb({ pinned: true }), { docCount: 0, updatedAt: null, latestDocId: null, latestTitle: null });
    expect(pinned).toContain(DOCS_COPY.docsPinnedBadge);
  });

  it('新鲜度文案映射覆盖五档', () => {
    expect(kbFreshnessLabel({ unit: 'now' })).toBe('刚刚');
    expect(kbFreshnessLabel({ unit: 'minute', count: 5 })).toBe('5 分钟前');
    expect(kbFreshnessLabel({ unit: 'hour', count: 2 })).toBe('2 小时前');
    expect(kbFreshnessLabel({ unit: 'day', count: 3 })).toBe('3 天前');
    expect(kbFreshnessLabel({ unit: 'date', label: '2026-12-17' })).toBe('2026-12-17');
  });
});
