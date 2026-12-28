/** 段落 / 标题对齐 schema 扩展（ADR-0063）：align 属性 ↔ 块尾 `<!--align:…-->` 标记，阅读与编辑器同源。 */
import { headingIdGenerator } from '@milkdown/kit/preset/commonmark';
import { $nodeSchema, $remark } from '@milkdown/kit/utils';
import { Fragment, type Node as ProseNode } from '@milkdown/kit/prose/model';
import type { MarkdownNode, SerializerState } from '@milkdown/kit/transformer';
import { alignMarker, normalizeStoredAlign, type StoredBlockAlign } from '../../../domain/docs/blockAlign.ts';
import { remarkBlockAlign } from '../remarkBlockAlign.ts';

export const blockAlignRemarkPlugin = $remark('remarkBlockAlign', () => remarkBlockAlign);

function alignFromDom(dom: unknown): StoredBlockAlign | null {
  const el = dom as { style?: { textAlign?: string }; getAttribute?: (name: string) => string | null } | null;
  const styleAlign = el?.style?.textAlign ?? '';
  if (styleAlign) return normalizeStoredAlign(styleAlign);
  return normalizeStoredAlign(el?.getAttribute?.('data-align') ?? el?.getAttribute?.('align'));
}

function alignDomAttrs(align: unknown): Record<string, string> {
  const stored = normalizeStoredAlign(align);
  return stored ? { style: `text-align:${stored}` } : {};
}

function mdAlign(node: MarkdownNode): StoredBlockAlign | null {
  return normalizeStoredAlign(node.blockAlign);
}

/** 与 Milkdown 段落序列化一致：末尾 hardbreak 不写入正文（避免行尾硬换行） */
function serializeText(state: SerializerState, node: ProseNode): void {
  if (!(node.childCount >= 1 && node.lastChild?.type.name === 'hardbreak')) {
    state.next(node.content);
    return;
  }
  const kept: ProseNode[] = [];
  node.content.forEach((child, _offset, index) => {
    if (index === node.childCount - 1) return;
    kept.push(child);
  });
  state.next(Fragment.fromArray(kept));
}

/** 替换 commonmark 的 paragraph：新增 align 属性与块尾标记序列化 */
export const alignedParagraphSchema = $nodeSchema('paragraph', () => ({
  content: 'inline*',
  group: 'block',
  attrs: { align: { default: null } },
  parseDOM: [{ tag: 'p', getAttrs: (dom) => ({ align: alignFromDom(dom) }) }],
  toDOM: (node) => ['p', alignDomAttrs(node.attrs.align), 0],
  parseMarkdown: {
    match: (node) => node.type === 'paragraph',
    runner: (state, node, type) => {
      state.openNode(type, { align: mdAlign(node) });
      if (node.children) state.next(node.children);
      else state.addText(typeof node.value === 'string' ? node.value : '');
      state.closeNode();
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === 'paragraph',
    runner: (state, node) => {
      const align = normalizeStoredAlign(node.attrs.align);
      state.openNode('paragraph');
      if (align) {
        if (node.content.size > 0) serializeText(state, node);
        state.addNode('html', undefined, alignMarker(align));
      } else if (node.content.size === 0) {
        state.addNode('html', undefined, '<br />');
      } else {
        serializeText(state, node);
      }
      state.closeNode();
    },
  },
}));

/** 替换 commonmark 的 heading：保留 level / id，新增 align 属性与块尾标记序列化 */
export const alignedHeadingSchema = $nodeSchema('heading', (ctx) => {
  const getId = ctx.get(headingIdGenerator.key);
  return {
    content: 'inline*',
    group: 'block',
    defining: true,
    attrs: {
      id: { default: '', validate: 'string' },
      level: { default: 1, validate: 'number' },
      align: { default: null },
    },
    parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({
      tag: `h${level}`,
      getAttrs: (dom) => ({
        level,
        id: (dom as HTMLElement).id,
        align: alignFromDom(dom),
      }),
    })),
    toDOM: (node) => [
      `h${node.attrs.level}`,
      { ...alignDomAttrs(node.attrs.align), id: node.attrs.id || getId(node) },
      0,
    ],
    parseMarkdown: {
      match: ({ type }) => type === 'heading',
      runner: (state, node, type) => {
        state.openNode(type, { level: Number(node.depth ?? 1), align: mdAlign(node) });
        state.next(node.children);
        state.closeNode();
      },
    },
    toMarkdown: {
      match: (node) => node.type.name === 'heading',
      runner: (state, node) => {
        const align = normalizeStoredAlign(node.attrs.align);
        state.openNode('heading', undefined, { depth: node.attrs.level });
        serializeText(state, node);
        if (align) state.addNode('html', undefined, alignMarker(align));
        state.closeNode();
      },
    },
  };
});
