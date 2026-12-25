/** 编辑器粘贴/复制适配控制器（M67-03）：与具体编辑器解耦，M68-02 的 Milkdown 编辑器直接接线。 */
import { convertPaste, normalizePlainText, type PasteNotice, type PasteResult } from '../../../domain/docs/paste.ts';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { buildDocCopyPayload, fillCopyEvent, type CopyEventLike } from '../clipboard.ts';

export interface DecidePasteInput {
  html?: string | null;
  text?: string;
  /** ⌘⇧V */
  forcePlain?: boolean;
  /** 光标在代码块内（按纯文本插入，不解析 HTML） */
  inCodeBlock?: boolean;
}

export interface PasteDecision {
  action: 'insert';
  text: string;
  mode: PasteResult['mode'];
  notices: PasteNotice[];
  droppedImages: number;
}

/** 标题输入框等表单控件内的粘贴/拖拽交给原生行为处理，编辑器不劫持（否则富文本会落进正文） */
export function isFormFieldTarget(target: unknown): boolean {
  const tag = (target as { tagName?: string } | null | undefined)?.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA';
}

/** 粘贴决策：⌘⇧V 或代码块内按纯文本；其余 HTML 走白名单转 Markdown，无 HTML 回退纯文本 */
export function decidePaste(input: DecidePasteInput): PasteDecision {
  if (input.forcePlain || input.inCodeBlock) {
    const text = normalizePlainText(input.text ?? '');
    return { action: 'insert', text, mode: 'plain', notices: [], droppedImages: 0 };
  }
  const result = convertPaste({ html: input.html, text: input.text, forcePlain: false });
  return {
    action: 'insert',
    text: result.markdown,
    mode: result.mode,
    notices: result.notices,
    droppedImages: result.droppedImages,
  };
}

export interface PasteEventLike {
  clipboardData: { getData(type: string): string } | null;
  shiftKey?: boolean;
}

export function readClipboardPaste(event: PasteEventLike): { html: string; text: string } {
  const data = event.clipboardData;
  if (!data) return { html: '', text: '' };
  try {
    return { html: data.getData('text/html'), text: data.getData('text/plain') };
  } catch {
    return { html: '', text: '' };
  }
}

/** 从粘贴事件得到决策；⌘⇧V 读 shiftKey，代码块由编辑器传入 inCodeBlock */
export function handlePasteEvent(
  event: PasteEventLike,
  opts: { inCodeBlock?: boolean; onNotice?: (notices: PasteNotice[]) => void } = {},
): PasteDecision {
  const { html, text } = readClipboardPaste(event);
  const decision = decidePaste({ html, text, forcePlain: Boolean(event.shiftKey), inCodeBlock: opts.inCodeBlock });
  if (decision.notices.length > 0) opts.onNotice?.(decision.notices);
  return decision;
}

/** 把降级提示码转为行内提示文案（用于编辑器顶部提示条） */
export function pasteNoticeLines(notices: readonly PasteNotice[], droppedImages = 0): string[] {
  const lines: string[] = [];
  for (const notice of notices) {
    if (notice === 'html-too-large') lines.push(DOCS_COPY.pasteHtmlTooLarge);
    else if (notice === 'html-too-complex') lines.push(DOCS_COPY.pasteHtmlTooComplex);
    else if (notice === 'text-truncated') lines.push(DOCS_COPY.pasteTextTruncated);
    else if (notice === 'tables-degraded') lines.push(DOCS_COPY.pasteTablesDegraded);
    else if (notice === 'images-dropped') lines.push(DOCS_COPY.pasteDroppedImages(Math.max(droppedImages, 1)));
  }
  return lines;
}

/** 复制事件：写入 plain / html / note+doc JSON 三个 MIME */
export function handleCopyEvent(event: CopyEventLike, markdown: string): boolean {
  return fillCopyEvent(event, buildDocCopyPayload(markdown));
}

/** 可编辑元素的最小插入接口（textarea / contenteditable 适配；单测用假对象） */
export interface InsertTarget {
  value?: string;
  selectionStart?: number | null;
  selectionEnd?: number | null;
  setRangeText?(replacement: string, start?: number, end?: number, selectionMode?: 'select' | 'start' | 'end' | 'preserve'): void;
  dispatchEvent?(event: Event): boolean;
}

export interface InsertDeps {
  execCommand?: (command: 'insertText', ui: boolean, value: string) => boolean;
  createInputEvent?: (type: string, init: { bubbles: boolean; inputType: string; data: string }) => Event;
}

/**
 * 单次编辑插入（一步撤销）：优先 execCommand('insertText') 走原生撤销栈；
 * 不可用时 setRangeText 替换选区并派发 input 事件，由编辑器把整段文本作为一次事务提交。
 */
export function insertTextAtSelection(target: InsertTarget, text: string, deps: InsertDeps = {}): boolean {
  const exec =
    deps.execCommand ??
    (typeof document !== 'undefined' && typeof document.execCommand === 'function'
      ? (cmd: 'insertText', ui: boolean, value: string) => document.execCommand(cmd, ui, value)
      : undefined);
  if (exec) {
    try {
      if (exec('insertText', false, text)) return true;
    } catch {
      // 退回 setRangeText
    }
  }
  if (typeof target.setRangeText !== 'function') return false;
  const current = target.value ?? '';
  const start = typeof target.selectionStart === 'number' ? target.selectionStart : current.length;
  const end = typeof target.selectionEnd === 'number' ? target.selectionEnd : start;
  target.setRangeText(text, start, end, 'end');
  const makeEvent =
    deps.createInputEvent ??
    (typeof InputEvent !== 'undefined'
      ? (type: string, init: { bubbles: boolean; inputType: string; data: string }) => new InputEvent(type, init)
      : undefined);
  target.dispatchEvent?.(makeEvent ? makeEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: text }) : new Event('input'));
  return true;
}
