import { describe, expect, it } from 'vitest';
import { decodeEntities, parseHtml, textContent, type HtmlElement, type HtmlNode } from './html.ts';

function el(node: HtmlNode | undefined): HtmlElement {
  if (!node || node.type !== 'element') throw new Error('not element');
  return node;
}

describe('实体解码', () => {
  it('命名与数字实体（含 hex）解码，非法码点返回空', () => {
    expect(decodeEntities('a &amp; b &lt;c&gt; &quot;d&quot; &#39;e&#39; &#x4e2d;')).toBe('a & b <c> "d" \'e\' 中');
    expect(decodeEntities('&nbsp;&mdash;&hellip;')).toBe('\u00a0—…');
    expect(decodeEntities('&#0;&#x110000;&#999999999;')).toBe('');
    expect(decodeEntities('&unknown; & plain')).toBe('&unknown; & plain');
  });
});

describe('容错 HTML 解析', () => {
  it('嵌套结构与属性（双引号/单引号/无引号/布尔）', () => {
    const { root } = parseHtml('<div id="a" class=box hidden><p title=\'t\'>Hi <b>there</b></p></div>');
    const div = el(root.children[0]);
    expect(div.tag).toBe('div');
    expect(div.attrs).toEqual({ id: 'a', class: 'box', hidden: '' });
    const p = el(div.children[0]);
    expect(p.attrs.title).toBe('t');
    expect(textContent(p)).toBe('Hi there');
  });

  it('未闭合标签自动归属父节点，错配结束标签向上弹栈', () => {
    const { root } = parseHtml('<div><p>one<p>two</div><b>three');
    expect(root.children.map((n) => (n.type === 'element' ? n.tag : 'text'))).toEqual(['div', 'b']);
    const div = el(root.children[0]);
    expect(div.children).toHaveLength(2);
    expect(textContent(div)).toBe('onetwo');
    expect(textContent(el(root.children[1]))).toBe('three');
  });

  it('注释、doctype、处理指令跳过，void 标签不吞后续内容', () => {
    const { root } = parseHtml('<!DOCTYPE html><!-- c --><?xml x?><p>a<br>b<img src="x">c<hr>d</p>');
    const p = el(root.children[0]);
    expect(p.children.map((n) => (n.type === 'element' ? n.tag : n.text))).toEqual(['a', 'br', 'b', 'img', 'c', 'hr', 'd']);
    expect(textContent(p)).toBe('abcd');
  });

  it('script/style 原文屏蔽内部尖括号与实体，不误造标签', () => {
    const { root } = parseHtml('<p>x</p><script>if (a < b) document.write("<img src=x>")</script><style>.a>b{}</style><p>y</p>');
    expect(root.children).toHaveLength(4);
    const script = el(root.children[1]);
    expect(script.tag).toBe('script');
    expect(el(root.children[2]).tag).toBe('style');
    expect(textContent(script)).toBe('');
    expect(textContent(script, false)).toContain('<img src=x>');
  });

  it('标签之间无内容的裸尖括号按文本保留', () => {
    const { root } = parseHtml('<p>1 < 2 且 a > b，还有 <不完整</p>');
    expect(textContent(el(root.children[0]))).toBe('1 < 2 且 a > b，还有 <不完整');
  });

  it('节点数上限：达到上限后标记 overflow 并截断后续节点', () => {
    const html = '<div>' + '<p>x</p>'.repeat(50) + '</div>';
    const { root, nodeCount, overflow } = parseHtml(html, 10);
    expect(overflow).toBe(true);
    expect(nodeCount).toBeLessThanOrEqual(10);
    expect(textContent(el(root.children[0]))).toBe('xxxx');
  });

  it('自闭合标签与未知标签不抛异常', () => {
    const { root } = parseHtml('<custom-a x="1" /><br/><my-tag>ok</my-tag>');
    expect(root.children).toHaveLength(3);
    expect(el(root.children[2]).tag).toBe('my-tag');
    expect(textContent(el(root.children[2]))).toBe('ok');
  });
});