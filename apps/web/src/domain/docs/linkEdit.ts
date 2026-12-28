/** 文档链接编辑纯函数（M153-01）：草稿校验、内链锁定、行内切片定位链接段与弹层锚点钳制。 */
import { classifyLink, type DocLinkKind } from './markdown.ts';

/** 行内子节点切片：给定位链接段用（非文本节点 href 为 null） */
export interface InlineSlice {
  size: number;
  text: string;
  href: string | null;
}

export interface LinkSegment {
  from: number;
  to: number;
  href: string;
  text: string;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface ElementRect {
  left: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

/** 内链（文档内链 / 卡片引用 / 附件）的显示文字跟随目标或语义，编辑弹层里只读，只允许改链接 */
export function isLockedLinkKind(kind: DocLinkKind): boolean {
  return kind === 'note' || kind === 'doc' || kind === 'attachment';
}

/**
 * 在行内切片序列里定位包含 pos 的连续链接段：相邻同 href 的文本节点合并为一段；
 * 光标位于段起点仍算在链接内（插入会带链接 mark），位于段终点算在链接之后。
 */
export function findLinkSegment(slices: readonly InlineSlice[], base: number, pos: number): LinkSegment | null {
  const segments: LinkSegment[] = [];
  let offset = base;
  for (const slice of slices) {
    const start = offset;
    const end = offset + slice.size;
    offset = end;
    if (slice.href === null) continue;
    const prev = segments[segments.length - 1];
    if (prev && prev.to === start && prev.href === slice.href) {
      prev.to = end;
      prev.text += slice.text;
    } else {
      segments.push({ from: start, to: end, href: slice.href, text: slice.text });
    }
  }
  return segments.find((seg) => seg.from <= pos && pos < seg.to) ?? null;
}

export type LinkDraftError = 'invalid';

export interface LinkDraft {
  text: string;
  href: string;
}

export type LinkDraftResult = { ok: true; text: string; href: string } | { ok: false; error: LinkDraftError };

/** 提交校验：链接必填且在 URL 白名单内（http / https / mailto / note / doc / attachment）；文本留空回退为链接地址 */
export function validateLinkDraft(draft: LinkDraft): LinkDraftResult {
  const href = draft.href.trim();
  if (href.length === 0 || classifyLink(href).kind === 'invalid') return { ok: false, error: 'invalid' };
  const text = draft.text.trim().length > 0 ? draft.text : href;
  return { ok: true, text, href };
}

export const LINK_DIALOG_GAP = 6;
export const LINK_DIALOG_MARGIN = 8;

/**
 * 弹层锚点定位：优先放在锚点下方，下方放不下翻到上方；水平与垂直都夹在视口内（窄屏不溢出）。
 * anchor 为链接 / 选区首行的视口矩形；size 为弹层实测尺寸。
 */
export function placeLinkDialog(anchor: ElementRect, size: Viewport, viewport: Viewport): { left: number; top: number } {
  const gap = LINK_DIALOG_GAP;
  const margin = LINK_DIALOG_MARGIN;
  const maxLeft = Math.max(margin, viewport.width - size.width - margin);
  const left = Math.min(Math.max(anchor.left, margin), maxLeft);
  let top = anchor.bottom + gap;
  if (top + size.height > viewport.height - margin) {
    const above = anchor.top - gap - size.height;
    top = above >= margin ? above : anchor.bottom + gap;
  }
  const maxTop = Math.max(margin, viewport.height - size.height - margin);
  return { left, top: Math.min(Math.max(top, margin), maxTop) };
}