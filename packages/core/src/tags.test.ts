import { describe, expect, it } from 'vitest';
import { isTagBoundary, isValidTagName, parseTags, renameTag, uniqueTags, rewriteTags } from './tags.ts';

describe('标签解析', () => {
  it('识别开头、空白与中文标点后的标签', () => {
    const tags = parseTags('#读书 这是一段文字，#读书/认知 和（#工作）以及、#灵感');
    expect(tags.map((t) => t.name)).toEqual(['读书', '读书/认知', '工作', '灵感']);
  });

  it('不把 URL 片段、C#、邮箱式写法当标签', () => {
    expect(parseTags('看 https://example.com/page#section 和 C# 以及 a#b')).toEqual([]);
    expect(parseTags('#tag#tag2').map((t) => t.name)).toEqual(['tag']);
  });

  it('URL 紧跟中文且片段位于可作标签边界的标点后时，也不算标签', () => {
    expect(parseTags('看https://example.com/?#frag 后面 #真标签').map((t) => t.name)).toEqual(['真标签']);
    expect(parseTags('参考https://x.com/path。#frag')).toEqual([]);
    expect(renameTag('看https://x.com/?#a #a', 'a', 'b')).toBe('看https://x.com/?#a #b');
  });

  it('最多 4 层、32 字；超限不算标签', () => {
    expect(parseTags('#a/b/c/d').map((t) => t.name)).toEqual(['a/b/c/d']);
    expect(parseTags('#a/b/c/d/e')).toEqual([]);
    expect(parseTags('#12345678901234567890123456789012')).toHaveLength(1); // 32 字
    expect(parseTags('#123456789012345678901234567890123')).toEqual([]); // 33 字
  });

  it('去掉尾部 / 与 -；全角标点结束标签', () => {
    expect(parseTags('#读书/，后面')).toMatchObject([{ name: '读书', text: '#读书' }]);
    expect(parseTags('#读书- 后面')).toMatchObject([{ name: '读书', text: '#读书' }]);
  });

  it('标签主体保留 % · ： 等符号，不被截断', () => {
    expect(parseTags('#5%的改变').map((t) => t.name)).toEqual(['5%的改变']);
    expect(parseTags('#读书·笔记 和 #项目：复盘').map((t) => t.name)).toEqual(['读书·笔记', '项目：复盘']);
    expect(parseTags('#v1.0').map((t) => t.name)).toEqual(['v1.0']);
  });

  it('尾部装饰标点去掉；含成对全角括号的标签保留括号内容', () => {
    expect(parseTags('#标签： 后面')).toMatchObject([{ name: '标签', text: '#标签' }]);
    expect(parseTags('#tag. 后面')).toMatchObject([{ name: 'tag', text: '#tag' }]);
    expect(parseTags('先 #读书，再 #工作（忙）').map((t) => t.name)).toEqual(['读书', '工作（忙）']);
    expect(parseTags('#得到/课程/万维钢·精英日课6（年度日更）\n正文')).toMatchObject([
      { name: '得到/课程/万维钢·精英日课6（年度日更）', start: 0, end: 22 },
    ]);
  });

  it('未闭合或落单的全角括号仍结束标签', () => {
    expect(parseTags('（#工作）以及、#灵感').map((t) => t.name)).toEqual(['工作', '灵感']);
    expect(parseTags('#工作（忙 后面').map((t) => t.name)).toEqual(['工作']);
    expect(parseTags('#工作）后面').map((t) => t.name)).toEqual(['工作']);
    expect(parseTags('#工作（a（b）） 后面').map((t) => t.name)).toEqual(['工作（a（b））']);
  });

  it('圆括号内含书名号 / 尖括号时整段算标签的一部分', () => {
    const name = '得到/课程/万维钢·高手修炼手册（《精英日课6》福利专享）';
    expect(parseTags(`#${name}\n正文`)).toMatchObject([{ name, start: 0, end: 1 + [...name].length }]);
    expect(parseTags('#读书《认知》 与 #资料〈摘录〉').map((t) => t.name)).toEqual([
      '读书《认知》',
      '资料〈摘录〉',
    ]);
  });

  it('书名号未闭合或括号交叉时结束标签', () => {
    expect(parseTags('#工作（《精英日课6》福利专享 后面').map((t) => t.name)).toEqual(['工作']);
    expect(parseTags('#工作（《精英日课6）福利专享》').map((t) => t.name)).toEqual(['工作']);
    expect(parseTags('#读书《认知 后面').map((t) => t.name)).toEqual(['读书']);
  });

  it('重复标签按 NFKC + 小写去重，保留首次写法', () => {
    const content = '#Work 一段 #work #Ｗｏｒｋ';
    const uniq = uniqueTags(content);
    expect(uniq).toHaveLength(1);
    expect(uniq[0]?.name).toBe('Work');
  });
});

describe('标签边界与合法名（补全/重命名共用）', () => {
  it('isTagBoundary：行首、空白、开括号、中文标点可开始标签；字母与 / 不可', () => {
    expect(isTagBoundary('')).toBe(true);
    expect(isTagBoundary(' ')).toBe(true);
    expect(isTagBoundary('\n')).toBe(true);
    expect(isTagBoundary('（')).toBe(true);
    expect(isTagBoundary('，')).toBe(true);
    expect(isTagBoundary('a')).toBe(false);
    expect(isTagBoundary('/')).toBe(false);
    expect(isTagBoundary('#')).toBe(false);
  });

  it('isValidTagName：最多 4 层、32 码点、允许字符；空层与非法字符拒绝', () => {
    expect(isValidTagName('读书/认知')).toBe(true);
    expect(isValidTagName('a/b/c/d')).toBe(true);
    expect(isValidTagName('a/b/c/d/e')).toBe(false);
    expect(isValidTagName('读书//认知')).toBe(false);
    expect(isValidTagName('5%的改变')).toBe(true);
    expect(isValidTagName('读书：笔记')).toBe(true);
    expect(isValidTagName('标签：')).toBe(false);
    expect(isValidTagName('带 空格')).toBe(false);
    expect(isValidTagName('年度日更（第6季）')).toBe(true);
    expect(isValidTagName('年度日更（《精英日课6》福利专享）')).toBe(true);
    expect(isValidTagName('年度日更（第6季')).toBe(false);
    expect(isValidTagName('年度日更第6季）')).toBe(false);
    expect(isValidTagName('年度日更（《第6季）')).toBe(false);
    expect(isValidTagName('#带井号')).toBe(false);
    expect(isValidTagName('')).toBe(false);
    expect(isValidTagName('12345678901234567890123456789012')).toBe(true);
    expect(isValidTagName('123456789012345678901234567890123')).toBe(false);
  });
});

describe('标签重命名 / 合并', () => {
  it('只改匹配的标签，保留 # 之外原文与其它标签', () => {
    const out = renameTag('今天 #读书/认知 和 #读书/认知/方法 以及 #读书笔记', '读书/认知', '阅读');
    expect(out).toBe('今天 #阅读 和 #读书/认知/方法 以及 #读书笔记');
  });

  it('合并到已存在的标签时不产生重复 #', () => {
    const out = renameTag('#a 和 #b', 'b', 'a');
    expect(out).toBe('#a 和 #a');
  });

  it('rewriteTags 返回 null 可删除标签', () => {
    const out = rewriteTags('前 #临时 后', (t) => (t.key === '临时' ? null : t.name));
    expect(out).toBe('前  后');
  });

  it('不误改 URL 里的 # 与普通文字', () => {
    const out = renameTag('https://x.com/#a #a', 'a', 'b');
    expect(out).toBe('https://x.com/#a #b');
  });
});
