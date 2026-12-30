import { describe, expect, it } from 'vitest';
import {
  docMentionMarkup,
  escapeRichText,
  isRichEmpty,
  mentionMarkup,
  parseInline,
  parseRich,
  richToPlain,
  richVisibleLength,
} from './richText.ts';

describe('轻标记富文本解析', () => {
  it('解析加粗、下划线、删除线与嵌套标记', () => {
    expect(parseInline('前 **加粗** 后')).toEqual([
      { kind: 'text', text: '前 ' },
      { kind: 'mark', mark: 'bold', children: [{ kind: 'text', text: '加粗' }] },
      { kind: 'text', text: ' 后' },
    ]);
    expect(parseInline('__下划线__ ~~删除~~')).toEqual([
      { kind: 'mark', mark: 'underline', children: [{ kind: 'text', text: '下划线' }] },
      { kind: 'text', text: ' ' },
      { kind: 'mark', mark: 'strike', children: [{ kind: 'text', text: '删除' }] },
    ]);
    expect(parseInline('**__一起__**')).toEqual([
      {
        kind: 'mark',
        mark: 'bold',
        children: [{ kind: 'mark', mark: 'underline', children: [{ kind: 'text', text: '一起' }] }],
      },
    ]);
  });

  it('未闭合标记按字面显示，反斜杠转义还原特殊字符', () => {
    expect(parseInline('**没有闭合')).toEqual([{ kind: 'text', text: '**没有闭合' }]);
    expect(parseInline('\\*\\*原文\\*\\*')).toEqual([{ kind: 'text', text: '**原文**' }]);
    expect(parseInline('****')).toEqual([]);
  });

  it('解析 @提及 标记，普通 @ 文本不受影响', () => {
    expect(parseInline('见 @[昨天的笔记](note:abc-123) 里')).toEqual([
      { kind: 'text', text: '见 ' },
      { kind: 'mention', id: 'abc-123', label: '昨天的笔记' },
      { kind: 'text', text: ' 里' },
    ]);
    expect(parseInline('mail@example.com')).toEqual([{ kind: 'text', text: 'mail@example.com' }]);
  });

  it('连续列表行分组为列表，普通行保留空行', () => {
    const blocks = parseRich('标题\n1. 第一条\n2. 第二条\n- 甲\n- 乙\n\n结尾');
    expect(blocks).toHaveLength(4);
    expect(blocks[0]).toEqual({ kind: 'flow', lines: [[{ kind: 'text', text: '标题' }]] });
    expect(blocks[1]).toMatchObject({ kind: 'list', ordered: true, start: 1 });
    expect((blocks[1] as Extract<(typeof blocks)[number], { kind: 'list' }>).items).toHaveLength(2);
    expect(blocks[2]).toMatchObject({ kind: 'list', ordered: false });
    expect(blocks[3]).toEqual({
      kind: 'flow',
      lines: [[], [{ kind: 'text', text: '结尾' }]],
    });
  });

  it('独占一行的 --- 解析为分割线，宽容首尾空白与更多连字符', () => {
    const blocks = parseRich('上\n---\n下');
    expect(blocks.map((b) => b.kind)).toEqual(['flow', 'divider', 'flow']);
    expect(parseRich('  -----  ')).toEqual([{ kind: 'divider' }]);
    expect(parseRich('-- 不足三个')).toMatchObject([{ kind: 'flow' }]);
    expect(parseRich('---不是独占行')).toMatchObject([{ kind: 'flow' }]);
  });

  it('分割线在纯文本里保留 --- 行，字数与输入一致', () => {
    expect(richToPlain('上\n---\n下')).toBe('上\n---\n下');
    expect(richVisibleLength('---')).toBe(3);
    expect(isRichEmpty('---')).toBe(false);
  });

  it('有序列表保留起始序号', () => {
    const blocks = parseRich('3. 从三开始\n4. 继续');
    expect(blocks[0]).toMatchObject({ kind: 'list', ordered: true, start: 3 });
  });

  it('纯文本提取去掉标记与提及语法，可选去掉列表前缀', () => {
    const text = '**重点** 和 @[旧笔记](note:id-1)\n1. 一\n2. 二';
    expect(richToPlain(text)).toBe('重点 和 @旧笔记\n1. 一\n2. 二');
    expect(richToPlain(text, { listMarkers: false })).toBe('重点 和 @旧笔记\n一\n二');
    expect(richToPlain('')).toBe('');
  });

  it('转义后可往返：字面星号不会被当成加粗', () => {
    const literal = '**原文** 与 __下划线__ 和 ~~删除~~ 以及 @[不是提及](note:x)';
    const escaped = escapeRichText(literal);
    expect(parseInline(escaped)).toEqual([{ kind: 'text', text: literal }]);
    expect(richToPlain(escaped)).toBe(literal);
  });

  it('可见字数不计标记符号与列表前缀', () => {
    expect(richVisibleLength('**你好**\n1. 世界')).toBe(4);
    expect(richVisibleLength('@[旧笔记](note:id-1)')).toBe(4);
  });

  it('生成 @提及 标记时清理标签里的方括号与空白', () => {
    expect(mentionMarkup('abc', ' 昨天 [草稿]\n 内容 ')).toBe('@[昨天 草稿 内容](note:abc)');
  });
});
describe('文档回链提及（doc:）', () => {
  it('解析 @[标题](doc:id) 为带 target 的提及，纯文本不带 @ 前缀', () => {
    expect(parseInline('摘录 @[年度计划](doc:doc-01) 的做法')).toEqual([
      { kind: 'text', text: '摘录 ' },
      { kind: 'mention', id: 'doc-01', label: '年度计划', target: 'doc' },
      { kind: 'text', text: ' 的做法' },
    ]);
    expect(richToPlain('摘录 @[年度计划](doc:doc-01) 的做法')).toBe('摘录 年度计划 的做法');
    expect(richVisibleLength('@[年度计划](doc:doc-01)')).toBe(4);
  });

  it('docMentionMarkup 清洗标签并可与解析互逆；非法 id 不生成提及', () => {
    const markup = docMentionMarkup('doc_9', ' 年度 [计划]\\ ');
    expect(markup).toBe('@[年度 计划](doc:doc_9)');
    expect(parseInline(markup)).toEqual([{ kind: 'mention', id: 'doc_9', label: '年度 计划', target: 'doc' }]);
    expect(parseInline('@[标题](doc:has space)')).toEqual([{ kind: 'text', text: '@[标题](doc:has space)' }]);
    expect(parseInline('@[标题](note:n1)')).toEqual([{ kind: 'mention', id: 'n1', label: '标题' }]);
  });

  it('摘录文本里的 @[ 被转义后按字面显示', () => {
    const escaped = escapeRichText('@[伪](doc:x)');
    expect(parseInline(escaped)).toEqual([{ kind: 'text', text: '@[伪](doc:x)' }]);
  });
});
