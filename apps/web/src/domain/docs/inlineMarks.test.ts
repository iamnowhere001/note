import { describe, expect, it } from 'vitest';
import {
  cssColorToHex,
  hasOtherRawHtml,
  inlineMarkCloseTag,
  inlineMarkOpenTag,
  normalizeHexColor,
  parseInlineMarkClose,
  parseInlineMarkOpen,
  stripInlineMarkTags,
} from './inlineMarks.ts';

describe('文档行内格式白名单词法（ADR-0057）', () => {
  it('十六进制归一为 6 位小写，非法值返回 null', () => {
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColor(' #d83931 ')).toBe('#d83931');
    expect(normalizeHexColor('d83931')).toBeNull();
    expect(normalizeHexColor('#12345')).toBeNull();
    expect(normalizeHexColor('red')).toBeNull();
  });

  it('CSS 颜色支持 hex / rgb / 基础命名色，透明返回 null', () => {
    expect(cssColorToHex('#FF0000')).toBe('#ff0000');
    expect(cssColorToHex('rgb(216, 57, 49)')).toBe('#d83931');
    expect(cssColorToHex('rgb(216 57 49 / 50%)')).toBe('#d83931');
    expect(cssColorToHex('rgba(0, 0, 0, 0)')).toBeNull();
    expect(cssColorToHex('red')).toBe('#ff0000');
    expect(cssColorToHex('transparent')).toBeNull();
    expect(cssColorToHex('var(--ink)')).toBeNull();
  });

  it('只认无属性 <u> 与单条 hex 声明的 <span style>，其它一律拒绝', () => {
    expect(parseInlineMarkOpen('<u>')).toEqual({ type: 'underline' });
    expect(parseInlineMarkOpen('<U >')).toEqual({ type: 'underline' });
    expect(parseInlineMarkOpen('<span style="color:#d83931">')).toEqual({ type: 'textColor', color: '#d83931' });
    expect(parseInlineMarkOpen("<span style='background-color: #FFF3A3'>")).toEqual({
      type: 'textBg',
      color: '#fff3a3',
    });
    expect(parseInlineMarkOpen('<span style="color:red">')).toBeNull();
    expect(parseInlineMarkOpen('<span style="color:#d83931;font-size:20px">')).toBeNull();
    expect(parseInlineMarkOpen('<span style="font-size:20px">')).toBeNull();
    expect(parseInlineMarkOpen('<span class="x" style="color:#d83931">')).toBeNull();
    expect(parseInlineMarkOpen('<font color="#ff0000">')).toBeNull();
    expect(parseInlineMarkOpen('<u class="x">')).toBeNull();
  });

  it('闭标签与生成标签稳定往返', () => {
    expect(parseInlineMarkClose('</u>')).toBe('u');
    expect(parseInlineMarkClose('</SPAN >')).toBe('span');
    expect(parseInlineMarkClose('</span class="x">')).toBeNull();
    expect(inlineMarkOpenTag('underline')).toBe('<u>');
    expect(inlineMarkOpenTag('textColor', '#ABC')).toBe('<span style="color:#aabbcc">');
    expect(inlineMarkOpenTag('textBg', 'not-color')).toBeNull();
    expect(inlineMarkCloseTag('textBg')).toBe('</span>');
  });

  it('支持门只剥白名单标签，其余原始 HTML 保留并判为不支持', () => {
    const ok = '前 <u>下划线</u> 与 <span style="color:#d83931">红**粗**</span> 后 <span style="background-color:#fff3a3">底</span>';
    expect(stripInlineMarkTags(ok)).toBe('前 下划线 与 红**粗** 后 底');
    expect(hasOtherRawHtml(ok)).toBe(false);
    expect(hasOtherRawHtml('<span style="font-size:20px">大</span>')).toBe(true);
    expect(hasOtherRawHtml('<div>块</div>')).toBe(true);
    expect(hasOtherRawHtml('<u>未闭合')).toBe(false);
  });
});