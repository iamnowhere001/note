import { describe, expect, it } from 'vitest';
import { classifyImage, classifyLink, countChars, createSlugger, formatDocTime, slugifyHeading } from './markdown.ts';

describe('文档链接白名单', () => {
  it('外链只放行 http/https 且给出域名', () => {
    expect(classifyLink('https://www.example.com/a?b=1')).toEqual({
      kind: 'external',
      href: 'https://www.example.com/a?b=1',
      domain: 'example.com',
      slug: null,
    });
    expect(classifyLink('http://sub.example.com')).toMatchObject({ kind: 'external', domain: 'sub.example.com' });
  });

  it('站内 scheme 解析出 id 与可选标题锚点', () => {
    expect(classifyLink('note:abc-123')).toEqual({ kind: 'note', href: 'abc-123', domain: null, slug: null });
    expect(classifyLink('doc:d1#%E7%AC%AC%E4%B8%80%E8%8A%82')).toEqual({
      kind: 'doc',
      href: 'd1',
      domain: null,
      slug: '第一节',
    });
    expect(classifyLink('attachment:a1')).toEqual({ kind: 'attachment', href: 'a1', domain: null, slug: null });
    expect(classifyLink('mailto:me@example.com').kind).toBe('mailto');
  });

  it('危险 scheme 与相对路径一律判为不可点', () => {
    for (const href of [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      './relative.md',
      '/abs/path',
      '#anchor',
      '',
      'note:',
      'doc:',
      'https://',
    ]) {
      expect(classifyLink(href).kind, href).toBe('invalid');
    }
  });
});

describe('文档图片地址分类', () => {
  it('attachment: 走本地附件，http(s) 走点击后加载', () => {
    expect(classifyImage('attachment:att-1')).toEqual({ kind: 'attachment', id: 'att-1' });
    expect(classifyImage('https://img.example.com/x.png')).toEqual({
      kind: 'external',
      href: 'https://img.example.com/x.png',
      domain: 'img.example.com',
    });
  });

  it('data:/file:/javascript:/相对路径图片拒绝渲染', () => {
    for (const src of ['data:image/png;base64,AAAA', 'data:text/html,<b>x</b>', 'file:///a.png', 'javascript:alert(1)', './a.png', '']) {
      expect(classifyImage(src).kind, src).toBe('invalid');
    }
  });
});

describe('标题 slug 与去重', () => {
  it('保留中文、去标点与 emoji、空白转连字符并小写 ASCII', () => {
    expect(slugifyHeading('Hello, World!')).toBe('hello-world');
    expect(slugifyHeading('第一节：安装与配置 🚀')).toBe('第一节安装与配置');
    expect(slugifyHeading('A / B  C')).toBe('a-b-c');
    expect(slugifyHeading('  ')).toBe('section');
    expect(slugifyHeading('！！！')).toBe('section');
  });

  it('同文档重复标题追加 -2、-3', () => {
    const slug = createSlugger();
    expect(slug('安装')).toBe('安装');
    expect(slug('安装')).toBe('安装-2');
    expect(slug('安装')).toBe('安装-3');
    expect(slug('其它')).toBe('其它');
  });
});

describe('字数与时间', () => {
  it('字数忽略空白码点', () => {
    expect(countChars('你好 世界\n\tok')).toBe(6);
    expect(countChars('')).toBe(0);
  });

  it('时间格式为 YYYY-MM-DD HH:mm', () => {
    const ms = new Date(2026, 11, 24, 9, 5).getTime();
    expect(formatDocTime(ms)).toBe('2026-12-24 09:05');
  });
});