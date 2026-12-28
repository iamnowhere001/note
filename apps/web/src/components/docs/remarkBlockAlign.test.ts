import { describe, expect, it } from 'vitest';
import { parseDoc, type MdNode } from './parse.ts';

function firstBlock(source: string): MdNode {
  const doc = parseDoc(source);
  return doc.tree.children?.[0] ?? doc.tree;
}

describe('块级对齐 remark 插件（ADR-0063）', () => {
  it('段落末尾标记剥离为 blockAlign，正文与纯文本不含标记', () => {
    const doc = parseDoc('居中段落<!--align:center-->\n');
    const p = doc.tree.children?.[0];
    expect(p?.type).toBe('paragraph');
    expect(p?.blockAlign).toBe('center');
    expect(p?.children?.map((c) => c.type)).toEqual(['text']);
    expect(p?.children?.[0]?.value).toBe('居中段落');
    expect(doc.plainText).toBe('居中段落');
  });

  it('标题与列表项段落同样支持块尾标记', () => {
    const heading = firstBlock('## 标题<!--align:right-->\n');
    expect(heading.type).toBe('heading');
    expect(heading.blockAlign).toBe('right');
    expect(heading.children?.[0]?.value).toBe('标题');

    const list = firstBlock('- 列表项<!--align:justify-->\n');
    expect(list.type).toBe('list');
    const paragraph = list.children?.[0]?.children?.[0];
    expect(paragraph?.type).toBe('paragraph');
    expect(paragraph?.blockAlign).toBe('justify');
    expect(paragraph?.children?.[0]?.value).toBe('列表项');
  });

  it('与行内格式共存：标记在行内标签之后仍能剥离', () => {
    const p = firstBlock('前 <span style="color:#d83931">红</span> 后<!--align:center-->\n');
    expect(p.blockAlign).toBe('center');
    expect(p.children?.map((c) => c.type)).toEqual(['text', 'textColor', 'text']);
  });

  it('独立标记行还原为同对齐的空段落', () => {
    const p = firstBlock('<!--align:center-->\n');
    expect(p.type).toBe('paragraph');
    expect(p.blockAlign).toBe('center');
    expect(p.children).toEqual([]);
    expect(parseDoc('<!--align:center-->\n').plainText).toBe('');
  });

  it('非法 / 左对齐 / 非末尾标记原样保留，不设置 blockAlign', () => {
    const left = firstBlock('文字<!--align:left-->\n');
    expect(left.blockAlign).toBeUndefined();
    expect(left.children?.map((c) => c.type)).toEqual(['text', 'html']);

    const leading = firstBlock('<!--align:center-->文字\n');
    expect(leading.type).toBe('html');
    expect(leading.blockAlign).toBeUndefined();

    const notLast = firstBlock('前<!--align:center-->后\n');
    expect(notLast.type).toBe('paragraph');
    expect(notLast.blockAlign).toBeUndefined();
    expect(notLast.children?.map((c) => c.type)).toEqual(['text', 'html', 'text']);

    const unknown = firstBlock('文字<!--align:middle-->\n');
    expect(unknown.blockAlign).toBeUndefined();
    expect(unknown.children?.map((c) => c.type)).toEqual(['text', 'html']);
  });
});
