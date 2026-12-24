import { describe, expect, it } from 'vitest';
import { DOC_LIMITS } from '@note/core';
import { normalizeMarkdownText, parseMarkdownUpload, planMarkdownImport } from './importMarkdown.ts';

const enc = new TextEncoder();

function upload(name: string, text: string) {
  return { name, bytes: enc.encode(text) };
}

describe('知识库批量导入 Markdown 解析', () => {
  it('标题优先取 frontmatter title 并保留 frontmatter 与正文原样', () => {
    const res = parseMarkdownUpload(upload('笔记.md', '---\ntitle: "暮色笔记"\ntags: [a]\n---\n# 正文里的标题\n\n内容'));
    expect(res).toEqual({
      ok: true,
      doc: {
        title: '暮色笔记',
        content: '---\ntitle: "暮色笔记"\ntags: [a]\n---\n# 正文里的标题\n\n内容',
      },
    });
  });

  it('没有 frontmatter title 时取文首首个 ATX H1，并把该行从正文移除', () => {
    const res = parseMarkdownUpload(upload('笔记.md', '\n\n# 探索和生发\n\n第一段\n第二段'));
    expect(res).toEqual({ ok: true, doc: { title: '探索和生发', content: '第一段\n第二段' } });
  });

  it('文首不是 H1 时不再向后寻找 H1，标题退回文件名', () => {
    const res = parseMarkdownUpload(upload('随想.md', '前言一句\n# 后面的标题\n正文'));
    expect(res).toEqual({ ok: true, doc: { title: '随想', content: '前言一句\n# 后面的标题\n正文' } });
  });

  it('H2 不算作文首标题', () => {
    const res = parseMarkdownUpload(upload('chapter.md', '## 小节\n正文'));
    expect(res).toEqual({ ok: true, doc: { title: 'chapter', content: '## 小节\n正文' } });
  });

  it('frontmatter 未闭合时按普通正文处理，标题退回文件名', () => {
    const text = '---\ntitle: 未闭合\n# 标题';
    const res = parseMarkdownUpload(upload('草稿.md', text));
    expect(res).toEqual({ ok: true, doc: { title: '草稿', content: text } });
  });

  it('frontmatter 没有 title 时仍从其后文首 H1 取标题', () => {
    const res = parseMarkdownUpload(upload('a.md', '---\nauthor: me\n---\n# 我来写\n正文'));
    expect(res).toEqual({ ok: true, doc: { title: '我来写', content: '---\nauthor: me\n---\n正文' } });
  });

  it('空文件按文件名生成空正文文档', () => {
    const res = parseMarkdownUpload(upload('空白.md', ''));
    expect(res).toEqual({ ok: true, doc: { title: '空白', content: '' } });
  });

  it('归一 CRLF/CR 并去掉 BOM', () => {
    expect(normalizeMarkdownText('\ufeff# 标题\r\n第一行\r第二行')).toBe('# 标题\n第一行\n第二行');
    const res = parseMarkdownUpload({ name: 'win.md', bytes: enc.encode('\ufeff# 视窗\r\n正文') });
    expect(res).toEqual({ ok: true, doc: { title: '视窗', content: '正文' } });
  });

  it('.MD / .markdown 扩展名均可导入，不是 Markdown 则跳过', () => {
    expect(parseMarkdownUpload(upload('A.MD', '# 标题')).ok).toBe(true);
    expect(parseMarkdownUpload(upload('b.markdown', '# 标题')).ok).toBe(true);
    expect(parseMarkdownUpload(upload('c.txt', '# 标题'))).toEqual({ ok: false, reason: 'unsupported' });
  });

  it('非法 UTF-8 字节跳过并给出原因', () => {
    const res = parseMarkdownUpload({ name: 'bad.md', bytes: new Uint8Array([0xc3, 0x28, 0xff]) });
    expect(res).toEqual({ ok: false, reason: 'encoding' });
  });

  it('正文超过上限跳过，恰好等于上限可导入', () => {
    const ok = parseMarkdownUpload(upload('limit.md', 'a'.repeat(DOC_LIMITS.docContent)));
    expect(ok.ok).toBe(true);
    const tooLarge = parseMarkdownUpload(upload('big.md', 'a'.repeat(DOC_LIMITS.docContent + 1)));
    expect(tooLarge).toEqual({ ok: false, reason: 'too-large' });
  });

  it('超长 H1 标题截到标题上限', () => {
    const res = parseMarkdownUpload(upload('long.md', `# ${'标'.repeat(DOC_LIMITS.docTitle + 20)}\n正文`));
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.doc.title.length).toBe(DOC_LIMITS.docTitle);
  });

  it('多文件计划逐文件独立判定：保留顺序、允许同名、跳过项带原因', () => {
    const plan = planMarkdownImport([
      upload('一.md', '# 第一篇\n正文一'),
      upload('二.md', '# 第一篇\n正文二'),
      { name: '坏编码.md', bytes: new Uint8Array([0xff, 0xfe]) },
      upload('附件.txt', 'x'),
      upload('超长.md', 'a'.repeat(DOC_LIMITS.docContent + 1)),
    ]);
    expect(plan.docs).toEqual([
      { name: '一.md', title: '第一篇', content: '正文一' },
      { name: '二.md', title: '第一篇', content: '正文二' },
    ]);
    expect(plan.skipped).toEqual([
      { name: '坏编码.md', reason: 'encoding' },
      { name: '附件.txt', reason: 'unsupported' },
      { name: '超长.md', reason: 'too-large' },
    ]);
  });
});
