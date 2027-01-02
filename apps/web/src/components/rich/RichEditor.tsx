/** 轻量富文本编辑器（contentEditable）：加粗/下划线/删除线/列表、选区浮动工具条、#标签 与 @memo 补全。
 *  DOM 是编辑期的事实来源：输入/命令后序列化为轻标记文本交给上层；上层外部改值（发送清空/草稿恢复/预填）才回填 DOM。 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { COPY } from '../../design/copy.ts';
import { createTagOption, detectTagToken, filterTagCandidates, type TagCandidate } from '../../domain/tags/tagCompletion.ts';
import { detectMentionToken, filterMentionOptions, type MentionTarget } from '../../domain/rich/mention.ts';
import {
  createMentionNode,
  fillEditor,
  refreshTagHighlights,
  registerTagHighlights,
  serializeEditor,
  unregisterTagHighlights,
} from './richDom.ts';
import {
  INITIAL_FORMAT_STATE,
  execFormat,
  getCaretContext,
  insertNodesAtCaret,
  placeCaret,
  plainTextNodes,
  readFormatState,
  replaceTextRange,
  sameFormatState,
  selectionInside,
  type FormatCommand,
  type FormatState,
} from './richSelection.ts';
import { completionListLabel, RichCompletionList, type PopoverOption } from './RichCompletionList.tsx';
import { RichFormatBar } from './RichFormatBar.tsx';
import { pasteClipboardContent } from './richPaste.ts';

export interface RichEditorHandle {
  focus: () => void;
  focusEnd: () => void;
  exec: (cmd: FormatCommand) => void;
  insertText: (text: string, opts?: { spaceBefore?: boolean }) => void;
  insertDivider: () => void;
}

export interface RichEditorProps {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  maxHeight?: number;
  mentionTargets?: MentionTarget[];
  excludeMentionId?: string;
  tags?: TagCandidate[];
  onSubmit?: () => void;
  onEscape?: () => void;
  onFormatStateChange?: (state: FormatState) => void;
  /** 粘贴内容里带图片文件时接管（不插入文本）；未提供则保持纯文本粘贴 */
  onPasteImages?: (files: File[]) => void;
  /** 补全弹层贴底停靠（M195-01）：不跟随光标、不进内联坐标，由样式表锚在底部工具行上方（Android 输入浮层用） */
  completionDock?: boolean;
}

interface ActiveToken {
  kind: 'tag' | 'mention';
  node: Text;
  start: number;
  end: number;
  prefix: string;
  key: string;
}

export const RichEditor = forwardRef<RichEditorHandle, RichEditorProps>(function RichEditor(
  {
    value,
    onChange,
    ariaLabel,
    placeholder,
    autoFocus = false,
    className,
    maxHeight,
    mentionTargets,
    excludeMentionId,
    tags,
    onSubmit,
    onEscape,
    onFormatStateChange,
    onPasteImages,
    completionDock = false,
  },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const lastValueRef = useRef<string | null>(null);
  const composingRef = useRef(false);
  const lastStateRef = useRef<FormatState>(INITIAL_FORMAT_STATE);
  const [token, setToken] = useState<ActiveToken | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [popoverPos, setPopoverPos] = useState({ left: 0, top: 0 });
  const [float, setFloat] = useState<{ left: number; top: number } | null>(null);
  const [formatState, setFormatState] = useState<FormatState>(INITIAL_FORMAT_STATE);

  // 最新回调与配置放进 ref，避免 selectionchange 监听频繁重绑
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;
  const onFormatRef = useRef(onFormatStateChange);
  onFormatRef.current = onFormatStateChange;
  const onPasteImagesRef = useRef(onPasteImages);
  onPasteImagesRef.current = onPasteImages;
  const cfgRef = useRef({ tags, mentionTargets, excludeMentionId, maxHeight });
  cfgRef.current = { tags, mentionTargets, excludeMentionId, maxHeight };

  const autoGrow = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    root.style.height = 'auto';
    const max = cfgRef.current.maxHeight;
    const h = root.scrollHeight;
    root.style.height = `${max ? Math.min(h, max) : h}px`;
    root.style.overflowY = max && h > max ? 'auto' : 'hidden';
  }, []);

  const emit = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const next = serializeEditor(root);
    root.dataset.empty = next.length === 0 ? 'true' : 'false';
    if (next !== lastValueRef.current) {
      lastValueRef.current = next;
      onChangeRef.current(next);
    }
    refreshTagHighlights();
    autoGrow();
  }, [autoGrow]);

  const refreshToken = useCallback(() => {
    const root = rootRef.current;
    if (!root || composingRef.current) return;
    const ctx = getCaretContext(root);
    let next: ActiveToken | null = null;
    if (ctx) {
      const cfg = cfgRef.current;
      if (cfg.tags) {
        const tt = detectTagToken(ctx.node.data, ctx.offset);
        if (tt) next = { kind: 'tag', node: ctx.node, start: tt.start, end: tt.end, prefix: tt.prefix, key: `tag:${tt.start}:${tt.prefix}` };
      }
      if (!next && cfg.mentionTargets) {
        const mt = detectMentionToken(ctx.node.data, ctx.offset);
        if (mt) next = { kind: 'mention', node: ctx.node, start: mt.start, end: mt.end, prefix: mt.prefix, key: `mention:${mt.start}:${mt.prefix}` };
      }
    }
    setToken((prev) => {
      if (!next) return prev === null ? prev : null;
      if (prev && prev.kind === next.kind && prev.node === next.node && prev.start === next.start && prev.end === next.end && prev.prefix === next.prefix) {
        return prev;
      }
      return next;
    });
  }, []);

  const reportState = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const inside = document.activeElement === root && selectionInside(root) !== null;
    const st = inside ? readFormatState() : INITIAL_FORMAT_STATE;
    if (sameFormatState(lastStateRef.current, st)) return;
    lastStateRef.current = st;
    setFormatState(st);
    onFormatRef.current?.(st);
  }, []);

  const syncSelection = useCallback(() => {
    const root = rootRef.current;
    const wrap = wrapRef.current;
    if (!root || !wrap || composingRef.current) return;
    reportState();
    const focused = document.activeElement === root;
    if (!focused) {
      setFloat(null);
      setToken((prev) => (prev === null ? prev : null));
      return;
    }
    const range = selectionInside(root);
    if (!range) {
      setFloat(null);
      return;
    }
    if (range.collapsed) {
      setFloat(null);
      refreshToken();
      return;
    }
    setToken((prev) => (prev === null ? prev : null));
    setDismissed(null);
    const rect = range.getBoundingClientRect();
    const wrapRect = wrap.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setFloat(null);
      return;
    }
    const FLOAT_BAR_HEIGHT = 44;
    const below = rect.bottom - wrapRect.top + 8;
    const above = rect.top - wrapRect.top - 46;
    // 优先放在选区下方；下方放不下（会盖住输入台底部工具条/发送键）时翻到选区上方
    const top = Math.round(below + FLOAT_BAR_HEIGHT <= wrapRect.height ? below : above);
    const anchorX = rect.left - wrapRect.left + rect.width / 2;
    const left = Math.round(Math.max(0, Math.min(anchorX - 116, Math.max(0, wrapRect.width - 232))));
    setFloat((prev) => (prev && prev.top === top && prev.left === left ? prev : { left, top }));
  }, [refreshToken, reportState]);

  // 注册编辑器到 #标签 高亮（CSS Custom Highlight API），卸载时清理
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    registerTagHighlights(root);
    return () => unregisterTagHighlights(root);
  }, []);

  // 挂载/外部改值时回填 DOM
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (value === lastValueRef.current) return;
    lastValueRef.current = value;
    fillEditor(root, value);
    refreshTagHighlights();
    autoGrow();
  }, [value, autoGrow]);

  useEffect(() => {
    document.addEventListener('selectionchange', syncSelection);
    return () => document.removeEventListener('selectionchange', syncSelection);
  }, [syncSelection]);

  // 补全弹层位置跟随光标
  useEffect(() => {
    if (!token) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const wrapRect = wrap.getBoundingClientRect();
    const sel = window.getSelection();
    let rect: DOMRect | null = null;
    if (sel && sel.rangeCount > 0) {
      const r = sel.getRangeAt(0).cloneRange();
      r.collapse(true);
      const rects = r.getClientRects();
      rect = rects.length > 0 ? (rects[0] as DOMRect) : r.getBoundingClientRect();
    }
    const left = rect ? Math.max(0, Math.min(rect.left - wrapRect.left, Math.max(0, wrapRect.width - 288))) : 0;
    const top = rect ? rect.bottom - wrapRect.top + 6 : 0;
    setPopoverPos({ left: Math.round(left), top: Math.round(top) });
  }, [token]);

  const focusEnd = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    // 定位由外层负责（笔记编辑保持原位置、输入台本就在首屏），聚焦时不触发浏览器滚动
    root.focus({ preventScroll: true });
    const range = root.ownerDocument.createRange();
    range.selectNodeContents(root);
    range.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    syncSelection();
  }, [syncSelection]);

  useEffect(() => {
    if (autoFocus) focusEnd();
    // 仅挂载时聚焦一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const execRef = useRef<(cmd: FormatCommand) => void>(() => undefined);
  const runFormat = useCallback(
    (cmd: FormatCommand) => {
      const root = rootRef.current;
      if (!root) return;
      execFormat(root, cmd);
      emit();
      syncSelection();
    },
    [emit, syncSelection],
  );
  execRef.current = runFormat;

  const runDivider = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const doc = root.ownerDocument;
    root.focus();
    const sel = window.getSelection();
    if (!sel) return;
    let range: Range | null = null;
    if (sel.rangeCount > 0) {
      const r = sel.getRangeAt(0);
      if (root.contains(r.commonAncestorContainer)) range = r;
    }
    if (!range) {
      range = doc.createRange();
      range.selectNodeContents(root);
      range.collapse(false);
    }
    if (!range.collapsed) {
      range.deleteContents();
      range.collapse(true);
    }
    const startEl = range.startContainer.nodeType === 1 ? (range.startContainer as Element) : range.startContainer.parentElement;
    if (startEl?.closest('[data-divider="true"]')) return;

    // 光标所在的最外层块（root 的直接子节点）；null 表示光标直接在 root 层
    let top: ChildNode | null = null;
    let cur: Node | null = startEl && startEl !== root ? startEl : null;
    while (cur && cur.parentNode !== root) cur = cur.parentNode;
    if (cur && cur.parentNode === root) top = cur as ChildNode;

    const divider = doc.createElement('div');
    divider.dataset.divider = 'true';
    divider.textContent = '---';
    // 分割线后补一个空行承接输入（contenteditable 的 br 尾行占位行为不稳定）
    const nextLine = doc.createElement('div');
    nextLine.appendChild(doc.createElement('br'));

    if (top) {
      top.after(divider);
      divider.after(nextLine);
    } else {
      let ref: Node | null = null;
      const sc = range.startContainer;
      if (sc === root) {
        ref = root.childNodes[range.startOffset] ?? null;
      } else if (sc.nodeType === 3 && range.startOffset < (sc as Text).data.length) {
        ref = (sc as Text).splitText(range.startOffset);
      } else {
        ref = sc.nextSibling;
      }
      if (ref && ref.parentNode === root) {
        root.insertBefore(divider, ref);
        divider.after(nextLine);
      } else {
        root.appendChild(divider);
        root.appendChild(nextLine);
      }
    }

    const caretRange = doc.createRange();
    caretRange.setStart(nextLine, 0);
    caretRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(caretRange);
    emit();
    refreshToken();
    syncSelection();
  }, [emit, refreshToken, syncSelection]);

  const tagOptions = useMemo<PopoverOption[]>(() => {
    if (!token || token.kind !== 'tag' || !tags) return [];
    const candidates = filterTagCandidates(tags, token.prefix);
    const list: PopoverOption[] = candidates.map((c) => ({
      key: `t-${c.key}`,
      kind: 'tag',
      label: `#${c.name}`,
      meta: String(c.count),
      insert: c.name,
    }));
    const created = createTagOption(token.prefix, candidates);
    if (created) {
      list.push({
        key: `t-new-${created}`,
        kind: 'tag',
        label: `${COPY.composerCreateTag} #${created}`,
        meta: COPY.composerCreateTagMeta,
        insert: created,
      });
    }
    return list;
  }, [token, tags]);

  const mentionOptions = useMemo<PopoverOption[]>(() => {
    if (!token || token.kind !== 'mention' || !mentionTargets) return [];
    return filterMentionOptions(mentionTargets, token.prefix, excludeMentionId).map((m) => ({
      key: `m-${m.id}`,
      kind: 'mention',
      label: `@${m.label.length > 0 ? m.label : COPY.mentionUntitled}`,
      meta: m.snippet,
      insert: m.label,
      noteId: m.id,
    }));
  }, [token, mentionTargets, excludeMentionId]);

  const options = token?.kind === 'tag' ? tagOptions : token?.kind === 'mention' ? mentionOptions : [];
  const popoverOpen = token !== null && dismissed !== token.key && options.length > 0;

  useEffect(() => {
    setActiveIndex(0);
  }, [token?.key]);

  const accept = useCallback(
    (opt: PopoverOption) => {
      const root = rootRef.current;
      const t = token;
      if (!root || !t || !t.node.isConnected) return;
      const after = t.node.data.slice(t.end);
      const needsSpace = after.length === 0 || !/^\s/.test(after);
      if (t.kind === 'tag') {
        const inserted = `#${opt.insert}${needsSpace ? ' ' : ''}`;
        const textNode = root.ownerDocument.createTextNode(inserted);
        replaceTextRange(t.node, t.start, t.end, [textNode]);
        placeCaret(textNode, inserted.length, root);
      } else {
        const mention = createMentionNode(root.ownerDocument, opt.noteId ?? '', opt.insert);
        const space = needsSpace ? root.ownerDocument.createTextNode(' ') : null;
        replaceTextRange(t.node, t.start, t.end, space ? [mention, space] : [mention]);
        if (space) placeCaret(space, 1, root);
        else placeCaret(mention, 0, root);
      }
      setToken(null);
      setDismissed(null);
      emit();
      refreshToken();
      syncSelection();
    },
    [token, emit, refreshToken, syncSelection],
  );

  useImperativeHandle(
    ref,
    () => ({
      focus: () => rootRef.current?.focus(),
      focusEnd,
      exec: (cmd) => execRef.current(cmd),
      insertText: (text, opts) => {
        const root = rootRef.current;
        if (!root) return;
        insertNodesAtCaret(root, plainTextNodes(text), opts);
        emit();
        refreshToken();
        syncSelection();
      },
      insertDivider: runDivider,
    }),
    [focusEnd, emit, refreshToken, syncSelection, runDivider],
  );

  const onInput = () => {
    if (composingRef.current) return;
    emit();
    refreshToken();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (composingRef.current || e.nativeEvent.isComposing) return;
    // 笔记流独立滚动容器会吃掉 macOS 浏览器的 End / Home 默认光标移动（变成滚动容器），这里显式按行首尾移动
    if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'End' || e.key === 'Home')) {
      const root = rootRef.current;
      const sel = window.getSelection();
      if (root && sel && selectionInside(root) && typeof sel.modify === 'function') {
        e.preventDefault();
        sel.modify(e.shiftKey ? 'extend' : 'move', e.key === 'End' ? 'forward' : 'backward', 'lineboundary');
        syncSelection();
      }
      return;
    }
    if (popoverOpen && token) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % options.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + options.length) % options.length);
        return;
      }
      // ⌘/Ctrl+Enter 永远走发送 / 保存（句尾 #标签 补全浮层打开时也不能吞掉）
      if ((e.key === 'Enter' || e.key === 'Tab') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        const opt = options[activeIndex] ?? options[0];
        if (opt) accept(opt);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissed(token.key);
        return;
      }
    }
    if ((e.metaKey || e.ctrlKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'enter') {
        e.preventDefault();
        onSubmitRef.current?.();
        return;
      }
      if (k === 'b' && !e.shiftKey) {
        e.preventDefault();
        runFormat('bold');
        return;
      }
      if (k === 'u' && !e.shiftKey) {
        e.preventDefault();
        runFormat('underline');
        return;
      }
      if (k === 'x' && e.shiftKey) {
        e.preventDefault();
        runFormat('strike');
        return;
      }
    }
    if (e.key === 'Escape') {
      if (onEscapeRef.current) {
        e.preventDefault();
        onEscapeRef.current();
      }
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const root = rootRef.current;
    if (!root) return;
    if (!pasteClipboardContent(root, e.clipboardData, onPasteImagesRef.current)) return;
    emit();
    refreshToken();
    syncSelection();
  };

  return (
    <div ref={wrapRef} className="rich-editor-wrap relative">
      <div
        ref={rootRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        aria-controls={popoverOpen ? 'rich-completion-listbox' : undefined}
        data-placeholder={placeholder ?? ''}
        spellCheck={false}
        className={className ? `rich-editor ${className}` : 'rich-editor'}
        onInput={onInput}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={() => {
          composingRef.current = false;
          emit();
          refreshToken();
          syncSelection();
        }}
        onScroll={() => setFloat(null)}
        onBlur={() => {
          setFloat(null);
          setDismissed(token ? token.key : null);
        }}
        onFocus={() => syncSelection()}
        onMouseUp={() => syncSelection()}
      />
      {popoverOpen && token && (
        <RichCompletionList
          options={options}
          activeIndex={activeIndex}
          left={popoverPos.left}
          top={popoverPos.top}
          dock={completionDock}
          label={completionListLabel(token.kind)}
          onPick={accept}
          onHover={setActiveIndex}
        />
      )}
      {float && (
        <RichFormatBar
          className="rich-float-toolbar absolute z-30"
          state={formatState}
          onExec={runFormat}
          onDivider={runDivider}
          style={{ left: float.left, top: float.top }}
        />
      )}
    </div>
  );
});