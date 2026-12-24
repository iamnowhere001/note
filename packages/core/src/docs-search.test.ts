import { describe, expect, it } from 'vitest';
import { buildDocSearchText, stripMarkdownForSearch } from './docs-search.ts';

describe('文档搜索文本（stripMarkdownForSearch / buildDocSearchText）', () => {
  it('去掉 Markdown 标记但保留图片 alt、链接文字与正文', () => {
    const md = '# 标题\n\n![示意图](https://a/b.png) 与 [链接文字](https://x)\n\n```ts\nconst a = 1;\n```\n\n> 引用 **加粗** `代码` <span>x</span>';
    const stripped = stripMarkdownForSearch(md);
    expect(stripped).toContain('标题');
    expect(stripped).toContain('示意图');
    expect(stripped).toContain('链接文字');
    expect(stripped).toContain('const a = 1;');
    expect(stripped).toContain('引用');
    expect(stripped).not.toContain('```');
    expect(stripped).not.toContain('https://');
    expect(stripped).not.toContain('**');
    expect(stripped).not.toContain('<span>');
  });

  it('构建的索引文本包含标题与正文 bigram 词元', () => {
    const text = buildDocSearchText('睡眠记录', '深度睡眠不错');
    expect(text).toContain('睡眠');
    expect(text).toContain('深度');
    expect(text).toContain('记录');
  });

  it('空内容不抛错', () => {
    expect(() => buildDocSearchText('', '')).not.toThrow();
    expect(stripMarkdownForSearch('')).toBe('');
  });
});
