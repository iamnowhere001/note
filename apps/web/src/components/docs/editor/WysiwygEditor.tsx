/** Milkdown 所见即所得编辑器（M68-02 / ADR-0052）：preserveSource 开；自绘选区工具条、斜杠菜单与查找。 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Editor,
  rootCtx,
  defaultValueCtx,
  preserveSourceCtx,
  editorViewCtx,
  editorStateCtx,
  documentSerializerCtx,
  markdownSourceKey,
  parserCtx,
  nodeViewCtx,
  prosePluginsCtx,
} from '@milkdown/kit/core';
import {
  commonmark,
  toggleStrongCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  setLinkCommand,
  removeLinkCommand,
} from '@milkdown/kit/preset/commonmark';
import { gfm, taskCheckboxPlugin } from '@milkdown/kit/preset/gfm';
import { history } from '@milkdown/kit/plugin/history';
import { listener, listenerCtx, listenerConfigCtx } from '@milkdown/kit/plugin/listener';
import { Slice, type Node as ProseNode } from '@milkdown/kit/prose/model';
import type { NodeView } from '@milkdown/kit/prose/view';
import { TextSelection } from '@milkdown/kit/prose/state';
import type { FindOptions } from '../../../domain/docs/findReplace.ts';
import { EMPTY_TOOLBAR_STATE, sameToolbarState, type InlineFormat, type ToolbarState } from '../../../domain/docs/toolbar.ts';
import { runBlockCommand, type BlockCommandKind } from './blockCommands.ts';
import { runEditorCommand, type EditorCommandKind } from './editorCommands.ts';
import { deriveToolbarState } from './toolbarState.ts';
import { SelectionToolbar, SLASH_ITEMS, SlashMenu, type SlashKind } from './EditorOverlays.tsx';
import { createImageNodeView } from './attachmentImageView.ts';
import { createParagraphFocusPlugin } from './paragraphFocusPlugin.ts';
import { WritingAssist } from './writingAssist.ts';
import { collectHits, selectHit, type Hit } from './proseSearch.ts';

export type { InlineFormat };

export interface WysiwygHandle {
  focus(): void;
  getMarkdown(): string;
  format(kind: InlineFormat): void;
  block(kind: BlockCommandKind): void;
  command(kind: EditorCommandKind): void;
  setLink(href: string): void;
  removeLink(): void;
  insertMarkdown(markdown: string): void;
  search(query: string, opts?: FindOptions): { total: number; index: number };
  next(direction: 1 | -1): { total: number; index: number };
  replaceCurrent(replacement: string): { total: number; index: number };
  replaceAll(replacement: string): number;
}

interface Props {
  initial: string;
  ariaLabel: string;
  onChange: (markdown: string) => void;
  onBlur?: () => void;
  onRequestLink?: () => void;
  onOverlayChange?: (open: boolean) => void;
  /** 光标所在块/行内标记变化（P0-5 工具条激活态） */
  onToolbarState?: (state: ToolbarState) => void;
  /** 查找条打开时隐藏选区工具条，避免遮挡顶部工具条 */
  hideSelectionBar?: boolean;
  typewriter?: boolean;
  paragraphFocus?: boolean;
}

interface SlashState { open: boolean; query: string; x: number; y: number; active: number; }

export const WysiwygEditor = forwardRef<WysiwygHandle, Props>(function WysiwygEditor(
  { initial, ariaLabel, onChange, onBlur, onRequestLink, onOverlayChange, onToolbarState, hideSelectionBar = false, typewriter = false, paragraphFocus = false },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const changeRef = useRef(onChange);
  const blurRef = useRef(onBlur);
  const linkRef = useRef(onRequestLink);
  const overlayRef = useRef(onOverlayChange);
  const toolbarRef = useRef(onToolbarState);
  toolbarRef.current = onToolbarState;
  const tbRef = useRef<ToolbarState>(EMPTY_TOOLBAR_STATE);
  const hideBarRef = useRef(hideSelectionBar);
  hideBarRef.current = hideSelectionBar;
  const assistRef = useRef<WritingAssist | null>(null);
  if (assistRef.current === null) {
    assistRef.current = new WritingAssist(() => editorRef.current?.action((c) => c.get(editorViewCtx)) ?? null);
  }
  changeRef.current = onChange;
  blurRef.current = onBlur;
  linkRef.current = onRequestLink;
  overlayRef.current = onOverlayChange;

  const hitsRef = useRef<Hit[]>([]);
  const indexRef = useRef(-1);
  const queryRef = useRef<{ query: string; opts?: FindOptions }>({ query: '' });
  const slashRef = useRef<SlashState>({ open: false, query: '', x: 0, y: 0, active: 0 });
  const [slash, setSlash] = useState<SlashState>(slashRef.current);
  const [bar, setBar] = useState<{ x: number; y: number } | null>(null);

  const updateSlash = (next: SlashState) => {
    const was = slashRef.current.open;
    slashRef.current = next;
    setSlash(next);
    if (was !== next.open) overlayRef.current?.(next.open);
  };

  const runFormat = (kind: InlineFormat) => {
    if (kind === 'bold') toggleStrongCommand.run();
    else if (kind === 'italic') toggleEmphasisCommand.run();
    else if (kind === 'strike') runEditorCommand('strike');
    else toggleInlineCodeCommand.run();
    editorRef.current?.action((ctx) => ctx.get(editorViewCtx).focus());
  };

  const applySlash = (kind: SlashKind) => {
    const editor = editorRef.current;
    const cur = slashRef.current;
    if (!editor) return;
    const view = editor.action((ctx) => ctx.get(editorViewCtx));
    const pos = view.state.selection.from;
    const len = cur.query.length + 1;
    if (len <= pos) {
      const tr = view.state.tr.delete(pos - len, pos);
      view.dispatch(tr);
    }
    runBlockCommand(kind);
    updateSlash({ open: false, query: '', x: 0, y: 0, active: 0 });
    editor.action((ctx) => {
      const v = ctx.get(editorViewCtx);
      v.dispatch(v.state.tr.scrollIntoView());
      v.focus();
    });
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    const editor = Editor.make()
      .use(commonmark)
      .use(gfm)
      .use(taskCheckboxPlugin)
      .use(history)
      .use(listener)
      .config((ctx) => {
        ctx.set(rootCtx, host);
        ctx.set(defaultValueCtx, initial);
        ctx.set(preserveSourceCtx, true);
        ctx.set(listenerConfigCtx, { debounce: 0 });
        // 运行时 nodeViewCtx 存 [节点名, 构造函数] 元组，类型声明窄化为 NodeView[]，此处按运行时约定注册
        {
          const imageView: [string, (node: ProseNode) => NodeView] = ['image', (node) => createImageNodeView(node)];
          ctx.update(nodeViewCtx, (entries) => [imageView, ...entries] as unknown as typeof entries);
        }
        ctx.update(prosePluginsCtx, (plugins) => [...plugins, createParagraphFocusPlugin(assistRef.current!.control)]);
        ctx.get(listenerCtx)
          .markdownUpdated((_ctx, markdown) => changeRef.current(markdown))
          .blur(() => blurRef.current?.())
          .stateUpdated((_ctx, state) => {
            const nextTb = deriveToolbarState(state);
            if (!sameToolbarState(tbRef.current, nextTb)) {
              tbRef.current = nextTb;
              toolbarRef.current?.(nextTb);
            }
            const view = editorRef.current?.action((c) => c.get(editorViewCtx));
            if (!view) return;
            const sel = state.selection;
            if (!sel.empty) {
              if (slashRef.current.open) updateSlash({ open: false, query: '', x: 0, y: 0, active: 0 });
              return;
            }
            // 斜杠菜单：空段落/行首输入 / 触发
            const parent = sel.$from.parent;
            if (parent.type.name === 'paragraph') {
              const before = parent.textBetween(0, sel.$from.parentOffset, '\n', '\n');
              const m = /^\/([\p{L}\p{N}]*)$/u.exec(before);
              if (m) {
                const coords = view.coordsAtPos(sel.from);
                const next: SlashState = {
                  open: true,
                  query: m[1] ?? '',
                  x: coords.left,
                  y: coords.bottom,
                  active: slashRef.current.open ? slashRef.current.active : 0,
                };
                updateSlash(next);
              } else if (slashRef.current.open) {
                updateSlash({ open: false, query: '', x: 0, y: 0, active: 0 });
              }
            } else if (slashRef.current.open) {
              updateSlash({ open: false, query: '', x: 0, y: 0, active: 0 });
            }
          })
          .selectionUpdated((_ctx, selection) => {
            if (selection.empty || hideBarRef.current) {
              setBar(null);
              return;
            }
            const view = editorRef.current?.action((c) => c.get(editorViewCtx));
            if (!view) return;
            try {
              const a = view.coordsAtPos(selection.from);
              const b = view.coordsAtPos(selection.to);
              setBar({ x: (a.left + b.right) / 2, y: Math.min(a.top, b.top) });
            } catch {
              setBar(null);
            }
          });
      });
    editorRef.current = editor;
    void editor
      .create()
      .then((created) => {
        if (disposed) {
          void created.destroy();
          return;
        }
        editorRef.current = created;
      })
      .catch(() => {
        if (!disposed) editorRef.current = null;
      });
    return () => {
      disposed = true;
      editorRef.current = null;
      void editor.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (hideSelectionBar) setBar(null);
  }, [hideSelectionBar]);

  // 段落聚焦/打字机开关变化时立即重算；滚动中暂停段落聚焦变淡（停顿后恢复）
  useEffect(() => {
    assistRef.current?.sync(typewriter, paragraphFocus);
  }, [paragraphFocus, typewriter]);

  useEffect(() => {
    const onScroll = () => assistRef.current?.onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      assistRef.current?.dispose();
    };
  }, []);

  // 斜杠菜单键盘导航（捕获阶段，优先于文档快捷键）
  useEffect(() => {
    if (!slash.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        updateSlash({ open: false, query: '', x: 0, y: 0, active: 0 });
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const cur = slashRef.current;
        const d = e.key === 'ArrowDown' ? 1 : -1;
        const active = (cur.active + d + SLASH_ITEMS.length) % SLASH_ITEMS.length;
        updateSlash({ ...cur, active });
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        const item = SLASH_ITEMS[slashRef.current.active] ?? SLASH_ITEMS[0]!;
        applySlash(item.kind);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slash.open]);

  useImperativeHandle(ref, () => ({
    focus: () => editorRef.current?.action((ctx) => ctx.get(editorViewCtx).focus()),
    getMarkdown: () => {
      const editor = editorRef.current;
      if (!editor) return initial;
      return editor.action((ctx) => {
        const state = ctx.get(editorStateCtx);
        return ctx.get(documentSerializerCtx)(state.doc, markdownSourceKey.getState(state));
      });
    },
    format: (kind) => runFormat(kind),
    block: (kind) => {
      runBlockCommand(kind);
      editorRef.current?.action((ctx) => ctx.get(editorViewCtx).focus());
    },
    command: (kind) => {
      runEditorCommand(kind);
      editorRef.current?.action((ctx) => ctx.get(editorViewCtx).focus());
    },
    setLink: (href) => {
      setLinkCommand.run({ href });
      editorRef.current?.action((ctx) => ctx.get(editorViewCtx).focus());
    },
    removeLink: () => {
      removeLinkCommand.run();
      editorRef.current?.action((ctx) => ctx.get(editorViewCtx).focus());
    },
    insertMarkdown: (markdown) => {
      const editor = editorRef.current;
      if (!editor || markdown.length === 0) return;
      editor.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        const parsed = ctx.get(parserCtx)(markdown);
        const slice = new Slice(parsed.content, 0, 0);
        view.dispatch(view.state.tr.replaceSelection(slice));
        view.focus();
        assistRef.current?.schedule();
      });
    },
    search: (query, opts) => {
      queryRef.current = { query, opts };
      const editor = editorRef.current;
      if (!editor) {
        hitsRef.current = [];
        indexRef.current = -1;
        return { total: 0, index: -1 };
      }
      const view = editor.action((ctx) => ctx.get(editorViewCtx));
      hitsRef.current = collectHits(view.state.doc, query, opts);
      indexRef.current = hitsRef.current.length > 0 ? 0 : -1;
      selectHit(editor, hitsRef.current[0]);
      assistRef.current?.schedule();
      return { total: hitsRef.current.length, index: indexRef.current };
    },
    next: (direction) => {
      const total = hitsRef.current.length;
      if (total === 0) return { total: 0, index: -1 };
      indexRef.current = (indexRef.current + direction + total) % total;
      selectHit(editorRef.current, hitsRef.current[indexRef.current]);
      assistRef.current?.schedule();
      return { total, index: indexRef.current };
    },
    replaceCurrent: (replacement) => {
      const editor = editorRef.current;
      const { query, opts } = queryRef.current;
      if (!editor || query.length === 0) return { total: 0, index: -1 };
      const view = editor.action((ctx) => ctx.get(editorViewCtx));
      const hit = hitsRef.current[indexRef.current];
      if (hit) {
        const tr = view.state.tr;
        if (replacement.length === 0) tr.delete(hit.from, hit.to);
        else tr.replaceWith(hit.from, hit.to, view.state.schema.text(replacement));
        view.dispatch(tr);
      }
      const total = (hitsRef.current = collectHits(view.state.doc, query, opts)).length;
      indexRef.current = total > 0 ? Math.min(indexRef.current, total - 1) : -1;
      selectHit(editor, hitsRef.current[Math.max(indexRef.current, 0)]);
      return { total, index: indexRef.current };
    },
    replaceAll: (replacement) => {
      const editor = editorRef.current;
      const { query, opts } = queryRef.current;
      if (!editor || query.length === 0) return 0;
      const view = editor.action((ctx) => ctx.get(editorViewCtx));
      const hits = collectHits(view.state.doc, query, opts);
      if (hits.length === 0) return 0;
      const tr = view.state.tr;
      for (let i = hits.length - 1; i >= 0; i--) {
        const h = hits[i]!;
        if (replacement.length === 0) tr.delete(h.from, h.to);
        else tr.replaceWith(h.from, h.to, view.state.schema.text(replacement));
      }
      view.dispatch(tr);
      const endPos = Math.min(hits[0]?.from ?? view.state.selection.from, view.state.doc.content.size);
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(endPos), 1)));
      hitsRef.current = [];
      indexRef.current = -1;
      return hits.length;
    },
  }));

  return (
    <div
      className="docs-wysiwyg"
      onKeyDown={(e) => assistRef.current?.onKeyDown(e.nativeEvent)}
      onPaste={() => assistRef.current?.onPaste()}
      onWheelCapture={() => assistRef.current?.onWheel()}
      onCompositionStart={() => assistRef.current?.composing(true)}
      onCompositionEnd={() => assistRef.current?.composing(false)}
    >
      <div className="docs-wysiwyg-surface docs-body" ref={hostRef} aria-label={ariaLabel} data-docs-wysiwyg />
      {slash.open ? <SlashMenu active={slash.active} x={slash.x} y={slash.y} onPick={applySlash} /> : null}
      {bar ? <SelectionToolbar x={bar.x} y={bar.y} onFormat={runFormat} onLink={() => linkRef.current?.()} /> : null}
    </div>
  );
});
