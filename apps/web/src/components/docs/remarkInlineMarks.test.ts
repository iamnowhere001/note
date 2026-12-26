import { describe, expect, it } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import { toMarkdown, type Options as ToMarkdownOptions } from 'mdast-util-to-markdown';
import type { Root } from 'mdast';
import { remarkInlineMarks } from './remarkInlineMarks.ts';

interface Ext {
  handlers?: Record<string, unknown>;
  extensions?: Ext[];
}

function parseWithPlugin(source: string): Root {
  const proc = unified().use(remarkParse).use(remarkGfm).use(remarkInlineMarks);
  return proc.runSync(proc.parse(source)) as Root;
}

function roundtrip(source: string): { tree: Root; markdown: string } {
  const proc = unified().use(remarkParse).use(remarkGfm).use(remarkInlineMarks);
  const tree = proc.runSync(proc.parse(source)) as Root;
  const data = proc.data() as { toMarkdownExtensions?: Ext[] };
  const extensions = data.toMarkdownExtensions as ToMarkdownOptions['extensions'];
  const markdown = toMarkdown(tree, { extensions });
  return { tree, markdown };
}

function paragraphChildren(tree: Root): unknown[] {
  const p = tree.children[0];
  return p && 'children' in p && Array.isArray(p.children) ? p.children : [];
}

describe('行内格式白名单 remark 插件（ADR-0057）', () => {
  it('把成对的 <u> / 着色 <span> 还原成行内节点并保留嵌套强调', () => {
    const tree = parseWithPlugin('前 <span style="color:#d83931">红**粗**字</span> 与 <u>下划线</u>\n');
    const children = paragraphChildren(tree) as Array<{ type: string; color?: string; children?: unknown[] }>;
    expect(children.map((n) => n.type)).toEqual(['text', 'textColor', 'text', 'underline']);
    expect(children[1]!.color).toBe('#d83931');
    expect((children[1]!.children ?? []).map((n) => (n as { type: string }).type)).toEqual(['text', 'strong', 'text']);
    expect((children[3]!.children ?? []).map((n) => (n as { type: string }).type)).toEqual(['text']);
  });

  it('嵌套颜色与背景色各自成节点', () => {
    const tree = parseWithPlugin('<u><span style="background-color:#fff3a3"><span style="color:#2a6bb5">字</span></span></u>\n');
    const children = paragraphChildren(tree) as Array<{
      type: string;
      color?: string;
      children?: Array<{ type: string; color?: string }>;
    }>;
    expect(children[0]!.type).toBe('underline');
    expect(children[0]!.children?.[0]?.type).toBe('textBg');
    expect(children[0]!.children?.[0]?.color).toBe('#fff3a3');
  });

  it('mdast 回写为白名单 HTML，与源文本逐字一致并再次往返稳定', () => {
    const src = '前 <span style="color:#d83931">红</span> <u>下划线</u> <span style="background-color:#fff3a3">底</span>\n';
    const first = roundtrip(src);
    expect(first.markdown).toBe(src);
    expect(roundtrip(first.markdown).markdown).toBe(src);
  });

  it('含强调 / 链接的着色文本往返后仍解析为同样的节点类型', () => {
    const src = '<span style="color:#2a6bb5">**粗**与[链](https://example.com)</span> 后文\n';
    const first = roundtrip(src);
    const inner = paragraphChildren(first.tree)[0] as { type: string; children?: Array<{ type: string }> };
    expect(inner.type).toBe('textColor');
    expect((inner.children ?? []).map((n) => n.type)).toEqual(['strong', 'text', 'link']);
    const second = roundtrip(first.markdown);
    const again = paragraphChildren(second.tree)[0] as { type: string };
    expect(again.type).toBe('textColor');
  });

  it('未闭合标签、非法 style 与非白名单 HTML 原样保留为 html 节点', () => {
    const unclosed = parseWithPlugin('<u>未闭合\n');
    expect(paragraphChildren(unclosed).map((n) => (n as { type: string }).type)).toEqual(['html', 'text']);

    const invalidStyle = parseWithPlugin('<span style="color:red">红</span>\n');
    expect(paragraphChildren(invalidStyle).map((n) => (n as { type: string }).type)).toEqual(['html', 'text', 'html']);

    const div = parseWithPlugin('<div class="x">块</div>\n');
    expect(JSON.stringify(div)).toContain('"type":"html"');
  });

  it('表格单元格与标题里的行内标签同样生效', () => {
    const table = parseWithPlugin('| 列 |\n| --- |\n| <u>格</u> |\n');
    expect(JSON.stringify(table)).toContain('"type":"underline"');
    const heading = parseWithPlugin('## <span style="color:#2f7a3d">绿题</span>\n');
    expect(JSON.stringify(heading)).toContain('"type":"textColor"');
  });
});