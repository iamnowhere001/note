/** 编辑态链接范围定位（M153-01）：把段落行内子节点转成切片，交给领域纯函数找连续链接段。 */
import type { EditorState } from '@milkdown/kit/prose/state';
import type { Mark, MarkType, Node as ProseNode } from '@milkdown/kit/prose/model';
import { findLinkSegment, type InlineSlice, type LinkSegment } from '../../../domain/docs/linkEdit.ts';

export function linkTypeOf(state: EditorState): MarkType | null {
  return state.schema.marks.link ?? null;
}

export function inlineSlices(parent: ProseNode, type: MarkType): InlineSlice[] {
  const slices: InlineSlice[] = [];
  parent.forEach((node) => {
    const link = node.isText ? node.marks.find((m) => m.type === type) : undefined;
    slices.push({
      size: node.nodeSize,
      text: node.isText ? node.text ?? '' : '',
      href: link ? String(link.attrs.href ?? '') : null,
    });
  });
  return slices;
}

/** 光标（或位置）落在哪个连续链接段里；代码块里不成立，起点计入、终点不计入 */
export function linkSegmentAtPos(state: EditorState, pos: number): LinkSegment | null {
  const type = linkTypeOf(state);
  if (!type) return null;
  const $pos = state.doc.resolve(pos);
  if ($pos.parent.type.name === 'code_block') return null;
  return findLinkSegment(inlineSlices($pos.parent, type), $pos.start(), pos);
}

/** 光标所在链接段；非空选区只有整段落在一个链接段内才返回该段（否则按给选区插链接处理） */
export function linkSegmentCovering(state: EditorState): LinkSegment | null {
  const { selection } = state;
  const seg = linkSegmentAtPos(state, selection.from);
  if (!seg) return null;
  if (selection.empty) return seg;
  if (selection.$from.parent !== selection.$to.parent) return null;
  return selection.to <= seg.to ? seg : null;
}

/** 取覆盖段内的链接 mark（保留 title 等属性） */
export function linkMarkAtPos(state: EditorState, pos: number): Mark | null {
  const type = linkTypeOf(state);
  if (!type) return null;
  const node = state.doc.nodeAt(pos);
  const mark = node?.marks.find((m) => m.type === type);
  if (mark) return mark;
  const $pos = state.doc.resolve(pos);
  return [...$pos.marks(), ...($pos.nodeAfter?.marks ?? [])].find((m) => m.type === type) ?? null;
}