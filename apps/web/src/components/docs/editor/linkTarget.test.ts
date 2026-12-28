import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LinkContext } from './proseLinkPlugin.ts';
import { canOpenLink, openLinkHref } from './linkTarget.ts';

function fakeCtx(overrides: Partial<LinkContext> = {}): LinkContext {
  return {
    getNote: () => null,
    noteState: () => 'missing',
    resolveDocHref: () => null,
    resolveDocTitle: () => null,
    embedRefresh: new Set(),
    ...overrides,
  };
}

describe('链接浮条打开动作（M153-01）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('外链与 mailto 始终可打开，新窗口带 noopener / noreferrer', () => {
    const open = vi.fn();
    vi.stubGlobal('window', { open });
    expect(canOpenLink('https://www.dedao.cn/course/article?id=abc', fakeCtx())).toBe(true);
    expect(canOpenLink('mailto:a@b.com', fakeCtx())).toBe(true);
    expect(openLinkHref('https://www.dedao.cn/course/article?id=abc', fakeCtx())).toBe(true);
    expect(open).toHaveBeenCalledWith('https://www.dedao.cn/course/article?id=abc', '_blank', 'noopener,noreferrer');
    expect(openLinkHref('javascript:alert(1)', fakeCtx())).toBe(false);
  });

  it('文档内链与卡片引用走既有回调；目标缺失时不可打开', () => {
    const onOpenDoc = vi.fn();
    const onOpenNote = vi.fn();
    const ready = fakeCtx({
      resolveDocHref: () => '#/docs/kb/doc',
      onOpenDoc,
      noteState: () => 'ok',
      onOpenNote,
    });
    expect(canOpenLink('doc:doc1#小节', ready)).toBe(true);
    expect(openLinkHref('doc:doc1#小节', ready)).toBe(true);
    expect(onOpenDoc).toHaveBeenCalledWith('doc1', '小节');
    expect(canOpenLink('note:n1', ready)).toBe(true);
    expect(openLinkHref('note:n1', ready)).toBe(true);
    expect(onOpenNote).toHaveBeenCalledWith('n1');

    const broken = fakeCtx({ noteState: () => 'missing' });
    expect(canOpenLink('doc:doc1', broken)).toBe(false);
    expect(canOpenLink('note:n1', broken)).toBe(false);
    expect(openLinkHref('doc:doc1', broken)).toBe(false);
  });
});