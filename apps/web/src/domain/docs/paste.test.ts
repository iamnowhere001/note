import { describe, expect, it } from 'vitest';
import { convertPaste, normalizePlainText, PASTE_LIMITS } from './paste.ts';

const md = (html: string, text = ''): string => convertPaste({ html, text }).markdown;

describe('结构白名单：标题、段落、强调与行内代码', () => {
  it('标题、段落、换行、分割线与行内样式', () => {
    const html = '<h1>标题</h1><p>第一行<br>第二行 <strong>粗</strong> <em>斜</em> <del>删</del> <code>x + y</code></p><hr><p>尾段</p>';
    expect(md(html)).toBe('# 标题\n\n第一行\n第二行 **粗** *斜* ~~删~~ `x + y`\n\n---\n\n尾段');
  });

  it('嵌套强调与粗体中的斜体', () => {
    expect(md('<p><strong>a <em>b</em></strong></p>')).toBe('**a *b***');
  });

  it('Markdown 特殊字符转义，不误生成语法', () => {
    expect(md('<p>星号 * 下划线 _ 方括号 [x] 尖括号 &lt;b&gt; 反引号 `</p>')).toBe('星号 \\* 下划线 \\_ 方括号 \\[x\\] 尖括号 \\<b\\> 反引号 \\`');
  });

  it('保留下划线、字体色与背景色（含 rgb / 嵌套同色去重），其余富样式丢弃', () => {
    const html =
      '<p><span style="color:rgb(216, 57, 49);font-size:20px;font-family:sans-serif"><font color="#D83931">红字</font></span>' +
      ' <u>下划线</u> <span style="background-color: rgb(255, 243, 196)">底色</span> <mark>标</mark> ' +
      '<span style="text-decoration: underline; color: red">下划红</span></p>';
    expect(md(html)).toBe(
      '<span style="color:#d83931">红字</span> <u>下划线</u> <span style="background-color:#fff3c4">底色</span> ' +
        '<span style="background-color:#fff3c4">标</span> <u><span style="color:#ff0000">下划红</span></u>',
    );
  });

  it('字体色与背景色同在一个 span 时拆成嵌套白名单标签，透明 / 非法颜色丢弃', () => {
    const html =
      '<p><span style="color:#2a6bb5;background-color:#e4f0fb">蓝底</span> <span style="color:transparent;background-color:var(--x)">原字</span></p>';
    expect(md(html)).toBe(
      '<span style="color:#2a6bb5"><span style="background-color:#e4f0fb">蓝底</span></span> 原字',
    );
  });

  it('Google Docs 无样式 b 包装视为透明容器', () => {
    const html = '<b style="font-weight:normal;" id="docs-internal-guid-123"><p><span style="font-weight:700">粗</span>普通</p></b>';
    expect(md(html)).toBe('粗普通');
  });

  it('Word 段落与空段落不产生多余空行', () => {
    const html = '<p class=MsoNormal>第一段</p><p class=MsoNormal>&nbsp;</p><p class=MsoNormal>第二段</p>';
    expect(md(html)).toBe('第一段\n\n第二段');
  });

  it('段落与标题保留 text-align / align 对齐为块尾标记（ADR-0063）', () => {
    const html =
      '<p style="text-align:center">居中</p><p align="right">右对齐</p><h2 style="text-align:justify">两端</h2>' +
      '<p style="text-align:left" align="center">左优先</p>';
    expect(md(html)).toBe(
      '居中<!--align:center-->\n\n右对齐<!--align:right-->\n\n## 两端<!--align:justify-->\n\n左优先',
    );
  });
});

describe('代码块与行内代码', () => {
  it('保留 language-* 语言标记，正文原样不转义', () => {
    const html = '<pre><code class="language-ts">const a = 1 &lt; 2;\nif (a) {}\n</code></pre>';
    expect(md(html)).toBe('```ts\nconst a = 1 < 2;\nif (a) {}\n```');
  });

  it('代码内容含三反引号时围栏自动加长', () => {
    const html = '<pre>```js\nx\n```</pre>';
    expect(md(html)).toBe('````\n```js\nx\n```\n````');
  });

  it('行内代码含反引号时使用更长围栏并补空格', () => {
    expect(md('<p><code>a`b</code></p>')).toBe('``a`b``');
    expect(md('<p><code>`a`</code></p>')).toBe('`` `a` ``');
  });
});

describe('列表、任务与引用', () => {
  it('无序/有序嵌套缩进与有序 start', () => {
    const html = '<ul><li>一<ul><li>一.1</li></ul></li><li>二</li></ul><ol start="3"><li>三</li><li>四</li></ol>';
    expect(md(html)).toBe('- 一\n  - 一.1\n- 二\n\n3. 三\n4. 四');
  });

  it('任务列表识别 checkbox（含 p 包裹）并去掉输入框', () => {
    const html = '<ul><li><input type="checkbox" checked>已完成</li><li><p><input type="checkbox">未完成</p></li></ul>';
    expect(md(html)).toBe('- [x] 已完成\n- [ ] 未完成');
  });

  it('列表项内段落与嵌套混排', () => {
    expect(md('<ul><li><p>标题行</p><p>第二段</p><ul><li>子项</li></ul></li></ul>')).toBe('- 标题行\n  第二段\n  - 子项');
  });

  it('引用块多行加 > 前缀，嵌套段落保持结构', () => {
    const html = '<blockquote><p>引一</p><p>引二</p></blockquote>';
    expect(md(html)).toBe('> 引一\n>\n> 引二');
  });
});

describe('表格', () => {
  it('简单表格转 Markdown，保留表头与对齐', () => {
    const html =
      '<table><thead><tr><th>名称</th><th align="right">数量</th><th style="text-align:center">说明</th></tr></thead>' +
      '<tbody><tr><td>甲</td><td>3</td><td>a|b</td></tr></tbody></table>';
    expect(md(html)).toBe('| 名称 | 数量 | 说明 |\n| --- | ---: | :---: |\n| 甲 | 3 | a\\|b |');
  });

  it('没有 th 的简单表格合成空表头，数据行全部保留', () => {
    const html = '<table><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table>';
    expect(md(html)).toBe('|  |  |\n| --- | --- |\n| a | b |\n| c | d |');
  });

  it('单元格列数不足补空列', () => {
    const html = '<table><tr><th>a</th><th>b</th></tr><tr><td>1</td></tr></table>';
    expect(md(html)).toBe('| a | b |\n| --- | --- |\n| 1 |  |');
  });

  it('合并单元格与嵌套表格降级为纯文本块并给出提示', () => {
    const merged = convertPaste({ html: '<table><tr><th>a</th><th>b</th></tr><tr><td colspan="2">跨列</td></tr></table>' });
    expect(merged.notices).toContain('tables-degraded');
    expect(merged.markdown).toBe('a | b\n\n跨列');
    const nested = convertPaste({ html: '<table><tr><td><table><tr><td>内</td></tr></table></td></tr></table>' });
    expect(nested.notices).toContain('tables-degraded');
    expect(nested.markdown).toContain('内');
  });
});

describe('链接与图片安全', () => {
  it('白名单 scheme 生成链接，相对路径与危险 scheme 只留文字', () => {
    const html =
      '<p><a href="https://example.com/a">外</a> <a href="mailto:a@b.com">信</a> <a href="note:n1">卡片</a> ' +
      '<a href="doc:d1#sec">文档</a> <a href="javascript:alert(1)">坏</a> <a href="./rel.md">相对</a> <a href="data:text/html,x">数据</a></p>';
    const out = md(html);
    expect(out).toContain('[外](https://example.com/a)');
    expect(out).toContain('[信](mailto:a@b.com)');
    expect(out).toContain('[卡片](note:n1)');
    expect(out).toContain('[文档](doc:d1#sec)');
    expect(out).not.toContain('javascript:');
    expect(out).toContain('坏');
    expect(out).not.toContain('[相对]');
    expect(out).toContain('相对');
    expect(out).not.toContain('data:text');
  });

  it('外链图片丢弃计数并提示；attachment: 图片保留', () => {
    const res = convertPaste({ html: '<p><img src="https://evil/x.png" alt="图"><img src="attachment:a1" alt="附件"></p>' });
    expect(res.droppedImages).toBe(1);
    expect(res.notices).toContain('images-dropped');
    expect(res.markdown).toBe('![附件](attachment:a1)');
    expect(res.markdown).not.toContain('evil');
  });

  it('script/style/iframe/svg/noscript/template/form 整棵子树丢弃（含内容）', () => {
    const html =
      '<p>保留</p><script>alert("x")</script><style>.a{color:red}</style><iframe src="x">内嵌</iframe>' +
      '<svg><text>矢量</text></svg><noscript>无脚本</noscript><template><p>模板</p></template><form><input value="x"><button>按钮</button></form>';
    expect(md(html)).toBe('保留');
  });

  it('HTML 注释与 doctype 被忽略', () => {
    expect(md('<!DOCTYPE html><!-- secret --><p>正文</p>')).toBe('正文');
  });
});

describe('超限降级与纯文本', () => {
  it('纯文本粘贴 CRLF 归一、去行尾空白；forcePlain 忽略 HTML', () => {
    expect(normalizePlainText('a  \r\nb\r\n')).toBe('a\nb\n');
    const res = convertPaste({ html: '<p><strong>粗</strong></p>', text: '纯文本\r\n第二行', forcePlain: true });
    expect(res.mode).toBe('plain');
    expect(res.markdown).toBe('纯文本\n第二行');
    expect(res.notices).toEqual([]);
  });

  it('没有 HTML 时回退纯文本', () => {
    const res = convertPaste({ html: '   ', text: '只有文字' });
    expect(res).toMatchObject({ mode: 'plain', markdown: '只有文字', notices: [] });
  });

  it('HTML 超过 2MB 降级为纯文本并提示', () => {
    const html = `<p>${'a'.repeat(PASTE_LIMITS.maxHtmlChars + 10)}</p>`;
    const res = convertPaste({ html, text: '文本回退' });
    expect(res.mode).toBe('plain');
    expect(res.notices).toContain('html-too-large');
    expect(res.markdown).toBe('文本回退');
  });

  it('节点数超过 10 万降级为纯文本并提示', () => {
    const html = '<div>' + '<span>x</span>'.repeat(50_050) + '</div>';
    const res = convertPaste({ html, text: '节点回退' });
    expect(res.mode).toBe('plain');
    expect(res.notices).toContain('html-too-complex');
    expect(res.markdown).toBe('节点回退');
  });

  it('纯文本超过 1MB 截断并提示', () => {
    const long = '字'.repeat(PASTE_LIMITS.maxTextChars + 100);
    const res = convertPaste({ html: '', text: long });
    expect(res.notices).toContain('text-truncated');
    expect(res.markdown.length).toBe(PASTE_LIMITS.maxTextChars);
  });

  it('HTML 无语义内容时回退到纯文本', () => {
    const res = convertPaste({ html: '<p>&nbsp;</p>', text: '兜底' });
    expect(res.markdown).toBe('兜底');
  });
});