import { describe, expect, it } from 'vitest';
import { buildDocSearchText, docSnippet, parseDocSearchQuery, searchDocsInMemory, stripMarkdownForSearch } from './docs-search.ts';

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

describe('文档搜索查询（parseDocSearchQuery / searchDocsInMemory / docSnippet）', () => {
  const kbs = [
    { id: 'k1', deletedAt: null },
    { id: 'k2', deletedAt: 10 },
  ];
  const docs = [
    { id: 'd1', kbId: 'k1', title: '睡眠记录', content: '今天**深度睡眠**不错，睡眠 8 小时', updatedAt: 100, deletedAt: null },
    { id: 'd2', kbId: 'k1', title: '运动', content: '跑步 5 公里', updatedAt: 200, deletedAt: null },
    { id: 'd3', kbId: 'k1', title: '睡眠删除', content: '睡眠', updatedAt: 300, deletedAt: 5 },
    { id: 'd4', kbId: 'k2', title: '睡眠库', content: '睡眠', updatedAt: 400, deletedAt: null },
  ];

  it('空查询与卡片筛选语法（#标签 / has:image / is:pinned / after:/before:）不返回文档', () => {
    expect(parseDocSearchQuery('   ')).toBeNull();
    expect(parseDocSearchQuery('#睡眠')).toBeNull();
    expect(parseDocSearchQuery('睡眠 #标签')).toBeNull();
    expect(parseDocSearchQuery('has:image 睡眠')).toBeNull();
    expect(parseDocSearchQuery('is:pinned 睡眠')).toBeNull();
    expect(parseDocSearchQuery('after:2026-01-01 睡眠')).toBeNull();
    expect(parseDocSearchQuery('睡眠')).toEqual(['睡眠']);
  });

  it('中文 1–2 字与多字子串均可匹配；已删文档 / 已删知识库不返回；多项词 AND', () => {
    expect(searchDocsInMemory(docs, kbs, '眠').map((h) => h.doc.id)).toEqual(['d1']);
    expect(searchDocsInMemory(docs, kbs, '睡眠').map((h) => h.doc.id)).toEqual(['d1']);
    expect(searchDocsInMemory(docs, kbs, '睡眠 小时').map((h) => h.doc.id)).toEqual(['d1']);
    expect(searchDocsInMemory(docs, kbs, '睡眠 跑步')).toEqual([]);
    expect(searchDocsInMemory(docs, kbs, '#睡眠')).toEqual([]);
  });

  it('命中片段去掉 Markdown 并在长文里围绕命中词截取', () => {
    expect(docSnippet('今天 **深度睡眠** 不错', ['睡眠'])).toBe('今天 深度睡眠 不错');
    const long = `${'开头'.repeat(60)} 关键词 ${'结尾'.repeat(60)}`;
    const snippet = docSnippet(long, ['关键词'], 30);
    expect(snippet).toContain('关键词');
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet.endsWith('…')).toBe(true);
    expect(snippet.length).toBeLessThanOrEqual(32);
  });
});
