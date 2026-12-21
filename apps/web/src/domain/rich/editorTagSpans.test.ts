import { describe, expect, it } from 'vitest';
import { parseTags } from '@note/core';
import { flattenEditorText, type EditorTextToken } from './editorTagSpans.ts';

function namesOf(tokens: EditorTextToken<string>[]): string[] {
  return parseTags(flattenEditorText(tokens).flat).map((t) => t.name);
}

describe('编辑器标签扁平文本', () => {
  it('块边界/换行处补换行：上一行末尾文字不会吞掉下一行行首的标签', () => {
    const tokens: EditorTextToken<string>[] = [
      { kind: 'break' }, // <div> 开始
      { kind: 'text', node: 'a', text: '#清晰思考/概率' },
      { kind: 'break' }, // </div><div>
      { kind: 'text', node: 'b', text: '#666' },
      { kind: 'break' },
      { kind: 'text', node: 'c', text: '正文里的 #v1.0 也算标签' },
      { kind: 'break' },
    ];
    expect(namesOf(tokens)).toEqual(['清晰思考/概率', '666', 'v1.0']);
  });

  it('<br> 换行后的数字标签同样识别', () => {
    const tokens: EditorTextToken<string>[] = [
      { kind: 'text', node: 'a', text: '第一行' },
      { kind: 'break' },
      { kind: 'text', node: 'b', text: '#666' },
    ];
    const { flat, segs } = flattenEditorText(tokens);
    expect(flat).toBe('第一行\n#666');
    expect(segs.map((s) => flat.slice(s.start, s.end))).toEqual(['第一行', '#666']);
    expect(namesOf(tokens)).toEqual(['666']);
  });

  it('同一行内被格式标签拆开的文本仍连续成一个标签', () => {
    const tokens: EditorTextToken<string>[] = [
      { kind: 'text', node: 'a', text: '#读书' },
      { kind: 'text', node: 'b', text: '/认知' },
    ];
    expect(namesOf(tokens)).toEqual(['读书/认知']);
  });

  it('开头与连续换行折叠，不影响偏移映射', () => {
    const { flat, segs } = flattenEditorText([
      { kind: 'break' },
      { kind: 'break' },
      { kind: 'text', node: 'a', text: '  #666' },
      { kind: 'break' },
      { kind: 'break' },
      { kind: 'text', node: 'b', text: '#标签' },
    ]);
    expect(flat).toBe('  #666\n#标签');
    expect(segs).toEqual([
      { node: 'a', start: 0, end: 6 },
      { node: 'b', start: 7, end: 10 },
    ]);
  });
});