import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DocDirectoryScope } from './DocDirectory.tsx';
import { RichContent } from './RichContent.tsx';

describe('卡片里的文档回链（doc:）', () => {
  it('文档存在时渲染为可点击的文档胶囊，不带 @ 前缀', () => {
    const html = renderToStaticMarkup(
      createElement(DocDirectoryScope, {
        store: { listDocs: () => [{ id: 'd1', kbId: 'kb1', deletedAt: null }] },
        version: 0,
        children: createElement(RichContent, { content: '摘录 @[年度计划](doc:d1)' }),
      }),
    );
    expect(html).toContain('class="rich-mention rich-mention--doc"');
    expect(html).toContain('data-doc-id="d1"');
    expect(html).toContain('title="打开文档"');
    expect(html).toContain('>年度计划</button>');
    expect(html).not.toContain('@年度计划');
  });

  it('目录里没有该文档时降级为纯文本（不渲染按钮）', () => {
    const html = renderToStaticMarkup(
      createElement(DocDirectoryScope, {
        store: { listDocs: () => [{ id: 'other', kbId: 'kb1', deletedAt: null }] },
        version: 0,
        children: createElement(RichContent, { content: '摘录 @[年度计划](doc:d1)' }),
      }),
    );
    expect(html).toContain('class="rich-mention-missing"');
    expect(html).toContain('title="文档已删除"');
    expect(html).not.toContain('<button');
  });

  it('卡片提及（note:）仍保持 @ 前缀与原有跳转标记', () => {
    const html = renderToStaticMarkup(createElement(RichContent, { content: '见 @[另一条](note:n1)' }));
    expect(html).toContain('data-mention-id="n1"');
    expect(html).toContain('>@另一条</button>');
  });
});
