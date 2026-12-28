/** 文档链接编辑命令（M153-01）：文本 + 链接双字段一次事务更新，保留加粗 / 颜色等其它行内格式。 */
import { $command } from '@milkdown/kit/utils';
import { TextSelection, type EditorState, type Transaction } from '@milkdown/kit/prose/state';
import type { Mark, MarkType } from '@milkdown/kit/prose/model';
import { isLockedLinkKind } from '../../../domain/docs/linkEdit.ts';
import { classifyLink } from '../../../domain/docs/markdown.ts';
import { linkMarkAtPos, linkSegmentCovering, linkTypeOf } from './linkRange.ts';

export interface LinkEditPayload {
  text: string;
  href: string;
}

function marksWithout(marks: readonly Mark[] | undefined, type: MarkType): Mark[] {
  return (marks ?? []).filter((m) => m.type !== type);
}

/**
 * 一次事务完成链接编辑：
 * - 光标在链接内（或选区整段位于链接内）：改整段文字 + 地址；内链文字锁定只改地址；文字未变时只换 mark。
 * - 非空选区：在选区上插链接；文字未改 / 跨块选区只加 mark（保留块结构），文字改了则替换选区文字。
 * - 光标处无链接：插入带链接 mark 的新文字（文字留空回退为地址）。
 * 链接不合法返回 null（不产生事务）。
 */
export function buildLinkEditTransaction(state: EditorState, payload: LinkEditPayload): Transaction | null {
  const href = payload.href.trim();
  if (href.length === 0 || classifyLink(href).kind === 'invalid') return null;
  const type = linkTypeOf(state);
  if (!type) return null;
  const { selection, doc, schema } = state;
  const covering = linkSegmentCovering(state);
  if (covering) {
    const existing = linkMarkAtPos(state, covering.from);
    const locked = isLockedLinkKind(classifyLink(covering.href).kind);
    const nextText = locked || payload.text.trim().length === 0 ? covering.text : payload.text;
    const mark = type.create({ href, title: existing?.attrs.title ?? null });
    const tr = state.tr;
    if (nextText === covering.text) {
      tr.removeMark(covering.from, covering.to, type).addMark(covering.from, covering.to, mark);
    } else {
      const marks = marksWithout(doc.nodeAt(covering.from)?.marks, type);
      marks.push(mark);
      tr.replaceWith(covering.from, covering.to, schema.text(nextText, marks));
      tr.setSelection(TextSelection.create(tr.doc, covering.from + nextText.length));
    }
    return tr.scrollIntoView();
  }
  if (!selection.empty) {
    const crossBlock = selection.$from.parent !== selection.$to.parent;
    const selectedText = crossBlock ? '' : doc.textBetween(selection.from, selection.to);
    const mark = type.create({ href, title: null });
    if (crossBlock || payload.text.trim().length === 0 || payload.text === selectedText) {
      const tr = state.tr;
      for (const range of selection.ranges) {
        tr.removeMark(range.$from.pos, range.$to.pos, type).addMark(range.$from.pos, range.$to.pos, mark);
      }
      return tr.scrollIntoView();
    }
    const marks = marksWithout(doc.nodeAt(selection.from)?.marks, type);
    marks.push(mark);
    const tr = state.tr.replaceWith(selection.from, selection.to, schema.text(payload.text, marks));
    tr.setSelection(TextSelection.create(tr.doc, selection.from + payload.text.length));
    return tr.scrollIntoView();
  }
  const $from = selection.$from;
  if (!$from.parent.type.allowsMarkType(type)) return null;
  const text = payload.text.trim().length > 0 ? payload.text : href;
  const mark = type.create({ href, title: null });
  const marks = marksWithout(state.storedMarks ?? $from.marks(), type);
  marks.push(mark);
  const tr = state.tr.replaceWith(selection.from, selection.to, schema.text(text, marks));
  tr.setSelection(TextSelection.create(tr.doc, selection.from + text.length));
  return tr.scrollIntoView();
}

export const setLinkEditCommand = $command<LinkEditPayload, 'SetLinkEdit'>(
  'SetLinkEdit',
  () => (payload = { text: '', href: '' }) => (state, dispatch) => {
    const tr = buildLinkEditTransaction(state, payload);
    if (!tr) return false;
    if (dispatch) dispatch(tr);
    return true;
  },
);