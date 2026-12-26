import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { normalizeLegacyNoteRefs, parseDoc } from './parse.ts';
import { Markdown } from './Markdown.tsx';

function render(content: string, extra: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(createElement(Markdown, { content, ...extra }));
}

describe('mdast 解析与大纲数据', () => {
  it('一次解析产出 TOC（含四级标题、五级起不进）、标题 id（重复追加 -2）与纯文本', () => {
    const parsed = parseDoc('# 第一节\n\n正文 **加粗**\n\n## 第一节\n\n### 小节\n\n#### 四级标题\n\n##### 五级不进大纲\n');
    expect(parsed.toc).toEqual([
      { id: '第一节', depth: 1, text: '第一节' },
      { id: '第一节-2', depth: 2, text: '第一节' },
      { id: '小节', depth: 3, text: '小节' },
      { id: '四级标题', depth: 4, text: '四级标题' },
    ]);
    expect(parsed.plainText).toContain('正文 加粗');
    expect(parsed.plainText).not.toContain('**');
  });

  it('脚注按定义顺序编号并收集定义表', () => {
    const parsed = parseDoc('引用[^a] 与 [^b]\n\n[^a]: 第一条\n[^b]: 第二条\n');
    expect(parsed.footnotes.get('a')).toBe(1);
    expect(parsed.footnotes.get('b')).toBe(2);
  });
});

describe('块级渲染', () => {
  it('正文标题下移一级：Markdown # → h2，并带锚点 id', () => {
    const html = render('# 标题一\n\n## 标题二\n');
    expect(html).toContain('<h2 id="标题一" class="docs-heading" data-depth="1" tabindex="-1">标题一</h2>');
    expect(html).toContain('<h3 id="标题二" class="docs-heading" data-depth="2" tabindex="-1">标题二</h3>');
  });

  it('提示块渲染为 aside + 语义标签；未知类型按普通引用', () => {
    const warning = render('> [!WARNING]\n> 小心操作\n');
    expect(warning).toContain('<aside class="docs-callout docs-callout-warning" aria-label="注意" data-callout="warning">');
    expect(warning).toContain('小心操作');
    const unknown = render('> [!FOO]\n> 普通内容\n');
    expect(unknown).toContain('<blockquote>');
    expect(unknown).not.toContain('<aside');
    expect(unknown).toContain('[!FOO]');
  });

  it('表格放进可聚焦横向滚动容器，首行是表头并保留对齐', () => {
    const html = render('| 名称 | 数值 |\n| --- | ---: |\n| a | 1 |\n');
    expect(html).toContain('role="region" aria-label="表格，可横向滚动" tabindex="0"');
    expect(html).toContain('<th scope="col">名称</th>');
    expect(html).toContain('<td style="text-align:right">1</td>');
  });

  it('任务列表复选框只读且禁用，普通列表保持语义', () => {
    const html = render('- [x] 已完成\n- [ ] 未完成\n\n1. 第一\n2. 第二\n');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-label="已完成"');
    expect(html).toContain('aria-label="未完成"');
    expect(html).toContain('<ol>');
    expect(html).toContain('<ul>');
  });

  it('代码块带语言标签、复制按钮与 role=status，未知语言退化纯文本', () => {
    const html = render('```ts\nconst a = 1;\n```\n\n```unknownlang\nplain text\n```\n');
    expect(html).toContain('data-lang="ts"');
    expect(html).toContain('aria-label="复制代码"');
    expect(html).toContain('role="status"');
    expect(html).toContain('class="language-typescript"');
    expect(html).toContain('const a = 1;');
    expect(html).toContain('plain text');
  });

  it('原始 HTML 与数学降级为纯文本/等宽源，不执行不解析', () => {
    const html = render('<script>alert(1)</script>\n\n$$\nE=mc^2\n$$\n\n行内 $x+y$\n');
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('docs-math-block');
    expect(html).toContain('docs-math-inline');
  });

  it('水平分割线、引用与段落', () => {
    const html = render('段落一\n\n> 引用\n\n---\n');
    expect(html).toContain('<p>段落一</p>');
    expect(html).toContain('<blockquote>');
    expect(html).toContain('<hr/>');
  });
});

describe('行内渲染与安全边界', () => {
  it('外链新窗口打开并提示域名，mailto 可点', () => {
    const html = render('[例子](https://www.example.com/a) [信](mailto:a@b.com)');
    expect(html).toContain(
      '<a class="docs-link" href="https://www.example.com/a" title="example.com" target="_blank" rel="noopener noreferrer">例子</a>',
    );
    expect(html).toContain('<a class="docs-link" href="mailto:a@b.com">信</a>');
  });

  it('javascript:/data:/相对路径链接只显示文本不生成可点链接', () => {
    const html = render('[x](javascript:alert(1)) [y](data:text/html,<script>1</script>) [z](./rel.md)');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('href="./rel.md"');
    expect(html).toContain('docs-link-invalid');
  });

  it('卡片引用生成站内链接并可标出已删除状态；文档内链解析失败时破链弱样式', () => {
    const noteHtml = render('[摘要](note:n1)', { noteRefState: () => 'missing' });
    expect(noteHtml).not.toContain('href="#/note/n1"');
    expect(noteHtml).toContain('docs-note-ref is-missing');
    expect(noteHtml).toContain('（卡片已删除）');
    const broken = render('[目标](doc:d1#sec)');
    expect(broken).toContain('docs-doc-link is-broken');
    expect(broken).not.toContain('href="#/docs');
    const ok = render('[目标](doc:d1#sec)', { resolveDocHref: (id: string, slug: string | null) => `#/docs/kb/${id}${slug ? `/${slug}` : ''}` });
    expect(ok).toContain('href="#/docs/kb/d1/sec"');
  });

  it('强调、删除线、行内代码与硬换行', () => {
    const html = render('**粗** *斜* ~~删~~ `code`\\\n下一行');
    expect(html).toContain('<strong>粗</strong>');
    expect(html).toContain('<em>斜</em>');
    expect(html).toContain('<del>删</del>');
    expect(html).toContain('<code class="docs-inline-code">code</code>');
    expect(html).toContain('<br/>');
  });

  it('中文标点紧贴强调符号时仍识别为加粗/斜体（与编辑器 cjk-friendly 规则一致）', () => {
    const sentence = render('**真正的君子，不是秩序的服从者，而是秩序的输出者。**先修炼自己的德行');
    expect(sentence).toContain('<strong>真正的君子，不是秩序的服从者，而是秩序的输出者。</strong>先修炼自己的德行');
    expect(sentence).not.toContain('**');
    const brackets = render('中文**「引号」**后文');
    expect(brackets).toContain('<p>中文<strong>「引号」</strong>后文</p>');
    const emphasis = render('*斜体。*后文');
    expect(emphasis).toContain('<em>斜体。</em>后文');
    const parsed = parseDoc('# **标题。**接正文\n\n**引言。**后文');
    expect(parsed.toc[0]?.text).toBe('标题。接正文');
    expect(parsed.plainText).toContain('引言。后文');
    expect(parsed.plainText).not.toContain('**');
  });

  it('行内代码与代码块里的星号和中文标点保持原样', () => {
    const inline = render('`**代码。**后`');
    expect(inline).toContain('<code class="docs-inline-code">**代码。**后</code>');
    const block = render('```\n**代码。**后\n```\n');
    expect(block).toContain('**代码。**后');
    expect(block).not.toContain('<strong>');
  });

  it('图片安全：外链图点击前不生成 <img>；data: 拒绝；附件图片给加载占位', () => {
    const external = render('![风景](https://img.example.com/a.png)');
    expect(external).not.toContain('<img');
    expect(external).toContain('外部图片 · 点击加载（img.example.com）');
    expect(external).toContain('<button type="button"');
    const dataUri = render('![data图](data:image/png;base64,AAAA)');
    expect(dataUri).not.toContain('<img');
    expect(dataUri).not.toContain('base64');
    expect(dataUri).toContain('data图');
    const attachment = render('![附件图](attachment:att-1)');
    expect(attachment).toContain('图片加载中');
  });

  it('恶意 HTML 样本不产生脚本、事件属性或可执行标签', () => {
    const html = render(
      '<img src=x onerror="alert(1)">\n\n<svg onload="alert(2)"></svg>\n\n<style>@import url(https://evil)</style>\n\n<form action="/x"><input name="a"></form>\n',
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<svg');
    expect(html).not.toContain('<style');
    expect(html).not.toContain('<form');
    expect(html).not.toMatch(/<[^>]+onerror=/);
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  });

  it('脚注引用与定义按顺序渲染', () => {
    const html = render('正文[^a]\n\n[^a]: 说明文字\n');
    expect(html).toContain('docs-fn-ref');
    expect(html).toContain('[1]');
    expect(html).toContain('<section class="docs-footnote" aria-label="脚注 1">');
    expect(html).toContain('说明文字');
  });

  it('引用式链接与定义表解析', () => {
    const html = render('[参考][r]\n\n[r]: https://example.com "标题"\n');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('title="标题"');
  });
});

describe('渲染器静态安全约束', () => {
  it('components/docs 源码不含 dangerouslySetInnerHTML', () => {
    const dir = import.meta.dirname;
    const files = readdirSync(dir).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\./.test(f));
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
      expect(/dangerouslySetInnerHTML\s*=/.test(src), f).toBe(false);
    }
  });
});

describe('卡片引用与嵌入（M67-02）', () => {
  it('旧写法 @[摘要](note:id) 兼容解析，代码围栏内不改写', () => {
    const src = '看 @[摘要](note:n1)\n\n```\n@[摘要](note:n1)\n```\n';
    expect(normalizeLegacyNoteRefs(src)).toBe('看 [摘要](note:n1)\n\n```\n@[摘要](note:n1)\n```\n');
    const html = render(src);
    expect(html).toContain('href="#/note/n1"');
    expect(html).toContain('docs-note-ref');
    expect(html).toContain('@[摘要](note:n1)');
  });

  it('已删除卡片引用显示原文 +「（卡片已删除）」弱样式，不渲染可点链接', () => {
    const html = render('[摘要](note:gone)', { noteRefState: () => 'missing' });
    expect(html).toContain('docs-note-ref is-missing');
    expect(html).toContain('摘要');
    expect(html).toContain('（卡片已删除）');
    expect(html).not.toContain('href="#/note/gone"');
  });

  it('独占段落的 ![标题](note:id) 交给嵌入渲染器；周围有文字时降级为行内胶囊', () => {
    const embed = render('![我的卡片](note:n1)', {
      renderNoteEmbed: (id: string, label: string) => `EMBED:${id}:${label}`,
    });
    expect(embed).toContain('EMBED:n1:我的卡片');
    expect(embed).not.toContain('<p><span class="docs-image"');
    const inline = render('前文 ![我的卡片](note:n1) 后文', {
      renderNoteEmbed: (id: string) => `EMBED:${id}`,
    });
    expect(inline).not.toContain('EMBED:');
    expect(inline).toContain('href="#/note/n1"');
    expect(inline).toContain('我的卡片');
  });

  it('未提供嵌入渲染器时独占段落也降级为行内胶囊', () => {
    const html = render('![卡片](note:n1)');
    expect(html).not.toContain('docs-image');
    expect(html).toContain('href="#/note/n1"');
  });

  it('文档内链支持跨库 slug 编码并保留可读标签', () => {
    const html = render('[第一节](doc:d2#%E7%AC%AC%E4%B8%80%E8%8A%82)', {
      resolveDocHref: (id: string, slug: string | null) => `#/docs/kb2/${id}/${slug ?? ''}`,
    });
    expect(html).toContain('href="#/docs/kb2/d2/第一节"');
    expect(html).toContain('>第一节<');
  });
});
