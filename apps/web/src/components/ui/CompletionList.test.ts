import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CompletionList } from './CompletionList.tsx';

const OPTIONS = [
  { key: 'tag-a', label: '#读书', meta: '3' },
  { key: 'mention-b', label: '一条笔记', meta: '提及' },
];

describe('补全列表共享组件', () => {
  it('输出 listbox、option、激活态与可定制的关键字/元信息样式', () => {
    const html = renderToStaticMarkup(
      createElement(CompletionList<{ key: string; label: string; meta: string }>, {
        id: 'demo-listbox',
        className: 'popover rich-popover',
        style: { left: 12, top: 24 },
        label: '补全',
        options: OPTIONS,
        activeIndex: 1,
        optionKey: (opt) => opt.key,
        metaClassName: (opt) => (opt.key.startsWith('mention') ? 'shrink-0 truncate' : 'tabular'),
        onPick: () => undefined,
        onHover: () => undefined,
      }),
    );
    expect(html).toContain('id="demo-listbox"');
    expect(html).toContain('role="listbox"');
    expect(html).toContain('aria-label="补全"');
    expect(html).toContain('class="popover rich-popover"');
    expect(html).toContain('left:12px');
    expect(html).toContain('top:24px');
    expect(html.match(/role="option"/g)).toHaveLength(2);
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('popover-option is-active');
    expect(html).toContain('class="truncate">#读书</span>');
    expect(html).toContain('class="tabular">3</span>');
    expect(html).toContain('class="shrink-0 truncate">提及</span>');
  });

  it('支持静态 meta 类名与无 id 的小窗列表', () => {
    const html = renderToStaticMarkup(
      createElement(CompletionList<{ insert: string; label: string; meta: string }>, {
        className: 'popover',
        label: '标签补全',
        options: [{ insert: '读书', label: '#读书', meta: '2' }],
        activeIndex: 0,
        optionKey: (opt, index) => `${opt.insert}-${index}`,
        metaClassName: 'tabular shrink-0 text-[11.5px]',
        onPick: () => undefined,
        onHover: () => undefined,
      }),
    );
    expect(html).not.toContain('id="');
    expect(html).toContain('aria-label="标签补全"');
    expect(html).toContain('class="tabular shrink-0 text-[11.5px]">2</span>');
  });
});
