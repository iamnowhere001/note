/** 编辑器链接目标读取与打开（M153-01）：⌘K / 选区浮条 / 链接浮条共用同一份链接文字、地址与锚点。 */
import type { EditorView } from '@milkdown/kit/prose/view';
import { LINK_DIALOG_MARGIN, isLockedLinkKind } from '../../../domain/docs/linkEdit.ts';
import { classifyLink } from '../../../domain/docs/markdown.ts';
import type { LinkContext } from './proseLinkPlugin.ts';
import { linkSegmentCovering } from './linkRange.ts';

export interface LinkAnchor {
  left: number;
  top: number;
  bottom: number;
}

export interface LinkTarget {
  text: string;
  href: string;
  /** 内链文字随目标或跨块选区不可改：弹层文本只读，只允许改链接 */
  readOnlyText: boolean;
  anchor: LinkAnchor;
}

function anchorOf(view: EditorView, from: number, to: number): LinkAnchor {
  try {
    const start = view.coordsAtPos(from);
    const end = view.coordsAtPos(to);
    return { left: start.left, top: Math.min(start.top, end.top), bottom: Math.max(start.bottom, end.bottom) };
  } catch {
    return { left: LINK_DIALOG_MARGIN, top: 96, bottom: 120 };
  }
}

export function readLinkTarget(view: EditorView): LinkTarget {
  const state = view.state;
  const covering = linkSegmentCovering(state);
  if (covering) {
    const kind = classifyLink(covering.href).kind;
    return {
      text: covering.text,
      href: covering.href,
      readOnlyText: isLockedLinkKind(kind),
      anchor: anchorOf(view, covering.from, covering.to),
    };
  }
  const sel = state.selection;
  const crossBlock = sel.$from.parent !== sel.$to.parent;
  const text = crossBlock ? '' : state.doc.textBetween(sel.from, sel.to);
  return { text, href: '', readOnlyText: crossBlock, anchor: anchorOf(view, sel.from, sel.to) };
}

export function canOpenLink(href: string, ctx: LinkContext): boolean {
  const info = classifyLink(href);
  if (info.kind === 'external' || info.kind === 'mailto') return true;
  if (info.kind === 'doc') return ctx.resolveDocHref(info.href, info.slug) !== null && Boolean(ctx.onOpenDoc);
  if (info.kind === 'note') return ctx.noteState(info.href) === 'ok' && Boolean(ctx.onOpenNote);
  return false;
}

/** 打开链接：外链 / mailto 新窗口打开；文档内链与卡片引用走既有回调；打不开返回 false */
export function openLinkHref(href: string, ctx: LinkContext): boolean {
  const info = classifyLink(href);
  if (info.kind === 'external' || info.kind === 'mailto') {
    window.open(href, '_blank', 'noopener,noreferrer');
    return true;
  }
  if (info.kind === 'doc') {
    if (ctx.resolveDocHref(info.href, info.slug) === null || !ctx.onOpenDoc) return false;
    ctx.onOpenDoc(info.href, info.slug);
    return true;
  }
  if (info.kind === 'note') {
    if (ctx.noteState(info.href) !== 'ok' || !ctx.onOpenNote) return false;
    ctx.onOpenNote(info.href);
    return true;
  }
  return false;
}