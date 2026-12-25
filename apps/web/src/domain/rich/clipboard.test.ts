import { describe, expect, it } from 'vitest';
import { clipboardHtmlToMarkup } from './clipboard.ts';
import { parseRich } from './richText.ts';

describe('剪贴板 HTML → 笔记富文本', () => {
  it('保留无序列表与有序列表，列表项逐行转成轻标记', () => {
    const html =
      '<!--StartFragment--><ul><li>Cloud 会更普及</li><li>Agent 更个人化</li></ul><ol start="2"><li>第一条</li><li>第二条</li></ol><!--EndFragment-->';
    const markup = clipboardHtmlToMarkup(html);
    expect(markup).toBe('- Cloud 会更普及\n- Agent 更个人化\n2. 第一条\n3. 第二条');
    const blocks = parseRich(markup);
    expect(blocks.map((b) => b.kind)).toEqual(['list', 'list']);
    expect(blocks[0]).toMatchObject({ kind: 'list', ordered: false });
    expect(blocks[1]).toMatchObject({ kind: 'list', ordered: true, start: 2 });
  });

  it('保留加粗 / 下划线 / 删除线，忽略颜色字号等样式', () => {
    const html =
      '<div style="color:red"><strong>重点</strong> 与 <span style="font-weight:700">粗体</span>、<u>下划线</u>、<s>删除</s></div>';
    expect(clipboardHtmlToMarkup(html)).toBe('**重点** 与 **粗体**、__下划线__、~~删除~~');
  });

  it('卡片渲染结构（flow + 列表 + 段落）逐行保住顺序', () => {
    const html =
      '<div class="rich-content"><span class="rich-flow">补充几个预测：<br>第一句</span><ul class="rich-list"><li>甲</li><li>乙</li></ul><span class="rich-flow">你的预测是什么？</span></div>';
    expect(clipboardHtmlToMarkup(html)).toBe('补充几个预测：\n第一句\n- 甲\n- 乙\n你的预测是什么？');
  });

  it('Google Docs 的整页 b 包裹不误判成加粗；脚本与图片被丢弃', () => {
    const html = '<b id="docs-internal-guid-1"><p>正文</p><script>alert(1)</script><img src="x"></b>';
    expect(clipboardHtmlToMarkup(html)).toBe('正文');
  });

  it('字面标记字符被转义，不会被当成富文本标记', () => {
    expect(clipboardHtmlToMarkup('<p>**不是粗体** 与 @[x](note:id)</p>')).toBe('\\**不是粗体\\** 与 \\@[x](note:id)');
  });

  it('空 HTML / 纯空白 / 超限返回空串，调用方回退纯文本', () => {
    expect(clipboardHtmlToMarkup('')).toBe('');
    expect(clipboardHtmlToMarkup('<div><br></div>')).toBe('');
    expect(clipboardHtmlToMarkup(`<p>${'a'.repeat(2_000_001)}</p>`)).toBe('');
  });
});
