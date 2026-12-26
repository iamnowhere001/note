/** 编辑态行内格式 mark（ADR-0057）：underline / textColor / textBg 与 Markdown 白名单内联 HTML 同源往返。 */
import { $mark, $remark } from '@milkdown/kit/utils';
import type { Mark, MarkType } from '@milkdown/kit/prose/model';
import { normalizeHexColor, type InlineMarkType } from '../../../domain/docs/inlineMarks.ts';
import { remarkInlineMarks } from '../remarkInlineMarks.ts';

/** 解析侧与序列化侧共用的 remark 插件（mdast 配对 + toMarkdown 处理器） */
export const inlineMarksRemarkPlugin = $remark('remarkInlineMarks', () => remarkInlineMarks);

function colorOf(value: unknown): string {
  return typeof value === 'string' ? (normalizeHexColor(value) ?? '') : '';
}

function openTagAttrs(type: Exclude<InlineMarkType, 'underline'>, mark: Mark): Record<string, string> {
  const hex = colorOf(mark.attrs.color);
  return hex ? { style: `--docs-inline-${type === 'textColor' ? 'color' : 'bg'}:${hex}` } : {};
}

export const underlineSchema = $mark('underline', () => ({
  attrs: {},
  parseDOM: [{ tag: 'u' }],
  toDOM: () => ['u', { class: 'docs-underline' }, 0],
  parseMarkdown: {
    match: (node) => node.type === 'underline',
    runner: (state, node, markType) => {
      state.openMark(markType);
      state.next(node.children);
      state.closeMark(markType);
    },
  },
  toMarkdown: {
    match: (mark) => mark.type.name === 'underline',
    runner: (state, mark) => {
      state.withMark(mark, 'underline', undefined);
    },
  },
}));

function colorMarkSchema(name: 'textColor' | 'textBg') {
  const cssProp = name === 'textColor' ? 'color' : 'background-color';
  const className = name === 'textColor' ? 'docs-text-color' : 'docs-text-bg';
  return $mark(name, () => ({
    attrs: { color: { default: '' } },
    parseDOM: [
      {
        style: cssProp,
        getAttrs: (value: string): false | { color: string } => {
          const hex = normalizeHexColor(value);
          return hex ? { color: hex } : false;
        },
      },
    ],
    toDOM: (mark: Mark) => {
      const hex = colorOf(mark.attrs.color);
      return hex
        ? ['span', { class: className, ...openTagAttrs(name, mark) }, 0]
        : ['span', { class: className }, 0];
    },
    parseMarkdown: {
      match: (node) => node.type === name,
      runner: (state, node, markType: MarkType) => {
        const color = colorOf(node.color);
        state.openMark(markType, color ? { color } : undefined);
        state.next(node.children);
        state.closeMark(markType);
      },
    },
    toMarkdown: {
      match: (mark) => mark.type.name === name,
      runner: (state, mark) => {
        const color = colorOf(mark.attrs.color);
        if (!color) return false;
        state.withMark(mark, name, undefined, { color });
      },
    },
  }));
}

export const textColorSchema = colorMarkSchema('textColor');
export const textBgSchema = colorMarkSchema('textBg');