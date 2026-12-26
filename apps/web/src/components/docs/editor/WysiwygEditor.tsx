/** Milkdown 所见即所得编辑器（M68-02 / ADR-0052）：preserveSource 开；自绘选区工具条、斜杠菜单与查找。 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Editor, rootCtx, defaultValueCtx, preserveSourceCtx, editorViewCtx, editorStateCtx,
  documentSerializerCtx, markdownSourceKey, parserCtx, nodeViewCtx, prosePluginsCtx,
} from '@milkdown/kit/core';
import { commonmark, remarkCjkFriendlyPlugin, setLinkCommand, removeLinkCommand } from '@milkdown/kit/preset/commonmark';
import { remarkCjkNodeGuardPlugin } from './cjkMarkdown.ts';
import { gfm, taskCheckboxPlugin } from '@milkdown/kit/preset/gfm';
import { history } from '@milkdown/kit/plugin/history';
import { listener, listenerCtx, listenerConfigCtx } from '@milkdown/kit/plugin/listener';
import { Slice, type Node as ProseNode } from '@milkdown/kit/prose/model';
import type { EditorView } from '@milkdown/kit/prose/view';
import type { FindOptions } from '../../../domain/docs/findReplace.ts';
import {
  EMPTY_TOOLBAR_STATE,
  sameToolbarState,
  type InlineFormat,
  type ToolbarBlock,
  type ToolbarState,
} from '../../../domain/docs/toolbar.ts';
import { runBlockCommand, type BlockCommandKind } from './blockCommands.ts';
import { runTurnSelection as runTurnSelectionCommand, serializeBlockMarkdown } from './blockSerialize.ts';
import { runEditorCommand, type EditorCommandKind } from './editorCommands.ts';
import { useInlineMarks } from './inlineMarkKit.ts';
import { createInlineMarkActions } from './inlineMarkActions.ts';
import { createUnderlineKeymapPlugin } from './inlineMarkCommands.ts';
import { deriveToolbarState } from './toolbarState.ts';
import type { BlockHandleHandle } from './BlockHandle.tsx';
import type { RefPickerKind } from '../../../domain/docs/refPicker.ts';
import type { EditorRefLinks } from './refLinks.ts';
import { useEditorLinkBridge } from './editorLinkBridge.ts';
import { useImeGuard } from './useImeGuard.ts';
import { WysiwygOverlays } from './WysiwygOverlays.tsx';
import { normalizeCalloutMarkers } from '../../../domain/docs/callout.ts';
import { createCalloutMarkerPlugin } from './blockquoteCallout.ts';
import { createWysiwygNodeViews } from './editorNodeViews.ts';
import { focusEditorAtCoords, focusEditorStart } from './editorCaret.ts';
import { appendMarkdownAtEnd } from './appendAtEnd.ts';
import { handleProseCopy } from './editorCopy.ts';
import { createParagraphFocusPlugin } from './paragraphFocusPlugin.ts';
import { WritingAssist } from './writingAssist.ts';
import { useEditorOverlays } from './useEditorOverlays.ts';
import { focusInSelectionChrome, useSelectionBar } from './useSelectionBar.ts';
import { askSelectionFromView } from './selectionBar.ts';
import { ProseFindSession } from './proseFindSession.ts';
import { useSlashMenu } from './useSlashMenu.ts';
export type { InlineFormat };
export interface WysiwygHandle {
  focus(): void;
  focusStart(): void;
  focusAtCoords(x: number, y: number): void;
  getMarkdown(): string;
  format(kind: InlineFormat): void;
  block(kind: BlockCommandKind): void;
  command(kind: EditorCommandKind): void;
  setLink(href: string): void;
  removeLink(): void;
  getActiveLink(): string;
  isInCodeBlock(): boolean;
  insertMarkdown(markdown: string): void;
  insertPlainText(text: string): void;
  closeSlash(): void;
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
  onRequestImage?: () => void;
  onRequestPicker?: (kind: RefPickerKind) => void;
  /** 选区问 AI（M104-06）：把当前选区纯文本交给文档旁注抽屉；不传则不显示入口 */
  onAskSelection?: (text: string) => void;
  refLinks?: EditorRefLinks;
  onOverlayChange?: (open: boolean) => void;
  /** 查找条打开时隐藏选区工具条，避免遮挡顶部工具条 */
  hideSelectionBar?: boolean;
  /** 进入编辑态时在文末追加的 Markdown 块（M104-08 要点插入）；就绪后追加一次 */
  appendOnReady?: string | null; onAppendDone?: () => void;
  /** 从阅读态点击进入时的视口落点（挂载后定位光标，找不到落文首） */
  initialCaret?: { x: number; y: number } | null;
  /** 查找条是否打开：文档变化时重算命中，避免替换使用过期偏移 */
  findActive?: boolean;
  onFindUpdate?: (res: { total: number; index: number }) => void;
  typewriter?: boolean;
  paragraphFocus?: boolean;
}
export const WysiwygEditor = forwardRef<WysiwygHandle, Props>(function WysiwygEditor(
  {
    initial,
    ariaLabel,
    onChange,
    onBlur,
    onRequestLink,
    onRequestImage,
    onRequestPicker,
    onAskSelection,
    refLinks,
    onOverlayChange,
    hideSelectionBar = false,
    appendOnReady = null,
    onAppendDone,
    initialCaret = null,
    findActive = false,
    onFindUpdate,
    typewriter = false,
    paragraphFocus = false,
  },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const changeRef = useRef(onChange);
  const blurRef = useRef(onBlur);
  const linkRef = useRef(onRequestLink);
  const appendRef = useRef(appendOnReady);
  const appendDoneRef = useRef(onAppendDone); appendDoneRef.current = onAppendDone;
  const tbRef = useRef<ToolbarState | null>(null);
  const [toolbar, setToolbar] = useState<ToolbarState>(EMPTY_TOOLBAR_STATE);
  const ariaLabelRef = useRef(ariaLabel);
  ariaLabelRef.current = ariaLabel;
  const labelSurface = () => {
    hostRef.current?.querySelector('.ProseMirror')?.setAttribute('aria-label', ariaLabelRef.current);
  };
  const assistRef = useRef<WritingAssist | null>(null);
  if (assistRef.current === null) {
    assistRef.current = new WritingAssist(() => editorRef.current?.action((c) => c.get(editorViewCtx)) ?? null);
  }
  changeRef.current = onChange;
  blurRef.current = onBlur;
  linkRef.current = onRequestLink;
  const findRef = useRef<ProseFindSession | null>(null);
  if (findRef.current === null) findRef.current = new ProseFindSession();
  const { bar, reposition, clear: clearBar } = useSelectionBar(hideSelectionBar);
  const initialCaretRef = useRef(initialCaret);
  const composingRef = useRef(false);
  const findActiveRef = useRef(findActive);
  findActiveRef.current = findActive;
  const findUpdateRef = useRef(onFindUpdate);
  findUpdateRef.current = onFindUpdate;
  const requestImageRef = useRef(onRequestImage);
  requestImageRef.current = onRequestImage;
  const requestPickerRef = useRef(onRequestPicker);
  requestPickerRef.current = onRequestPicker;
  const linkBridge = useEditorLinkBridge(refLinks, editorRef);
  const lastDocRef = useRef<ProseNode | null>(null);
  const [view, setView] = useState<EditorView | null>(null);
  const blockHandleRef = useRef<BlockHandleHandle>(null);
  const { slashOverlayRef, blockOverlayRef, styleOverlayRef, styleMenuCloseRef, styleMenuOpenRef } = useEditorOverlays(onOverlayChange);
  const slashMenu = useSlashMenu({ editorRef, overlayRef: slashOverlayRef, requestImageRef, requestPickerRef });
  useImeGuard(composingRef);
  const focusView = () => editorRef.current?.action((ctx) => ctx.get(editorViewCtx).focus());
  const markActions = createInlineMarkActions(focusView);
  const runBlock = (kind: BlockCommandKind) => { runBlockCommand(kind); focusView(); };
  const runTurnSelection = (kind: ToolbarBlock) => runTurnSelectionCommand(editorRef.current, kind);
  const serializeBlock = (index: number): string => serializeBlockMarkdown(editorRef.current, index);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    const editor = useInlineMarks(Editor.make().use(commonmark).use(gfm))
      .use(remarkCjkFriendlyPlugin)
      .use(remarkCjkNodeGuardPlugin)
      .use(taskCheckboxPlugin)
      .use(history)
      .use(listener)
      .config((ctx) => {
        ctx.set(rootCtx, host);
        ctx.set(defaultValueCtx, initial);
        ctx.set(preserveSourceCtx, true);
        ctx.set(listenerConfigCtx, { debounce: 0 });
        // 运行时 nodeViewCtx 存 [节点名, 构造函数] 元组，类型声明窄化为 NodeView[]，此处按运行时约定注册
        ctx.update(nodeViewCtx, (entries) => [...createWysiwygNodeViews(linkBridge.ctx), ...entries] as unknown as typeof entries);
        ctx.update(prosePluginsCtx, (plugins) => [
          linkBridge.plugin,
          createCalloutMarkerPlugin(),
          createUnderlineKeymapPlugin(),
          ...plugins,
          createParagraphFocusPlugin(assistRef.current!.control),
        ]);
        ctx.get(listenerCtx)
          .markdownUpdated((_ctx, markdown) => changeRef.current(normalizeCalloutMarkers(markdown)))
          .blur(() => {
            blurRef.current?.();
            window.setTimeout(() => {
              if (!focusInSelectionChrome()) clearBar();
            }, 0);
          })
          .stateUpdated((_ctx, state) => {
            const prevDoc = lastDocRef.current;
            if (state.doc !== prevDoc) {
              lastDocRef.current = state.doc;
              if (findActiveRef.current) {
                const res = findRef.current?.onDocChanged(state.doc);
                if (res) findUpdateRef.current?.(res);
              }
            }
            const nextTb = deriveToolbarState(state);
            const prevTb = tbRef.current;
            if (!prevTb || !sameToolbarState(prevTb, nextTb)) {
              tbRef.current = nextTb;
              setToolbar(nextTb);
            }
            const view = editorRef.current?.action((c) => c.get(editorViewCtx));
            if (view) slashMenu.syncFromState(view, state);
          })
          .selectionUpdated(() => {
            // listener 在 state.apply 内触发，此刻 view.state 仍是旧文档（换列表会改变文档长度），延到微任务读取新状态再定位
            queueMicrotask(() => {
              const view = editorRef.current?.action((c) => c.get(editorViewCtx));
              reposition(view);
            });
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
        setView(created.action((c) => c.get(editorViewCtx)));
        labelSurface();
        const pendingAppend = appendRef.current;
        if (pendingAppend) {
          appendRef.current = null;
          appendMarkdownAtEnd(created, pendingAppend);
          appendDoneRef.current?.();
        }
        if (initialCaretRef.current) {
          focusEditorAtCoords(created, initialCaretRef.current.x, initialCaretRef.current.y);
          initialCaretRef.current = null;
        }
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
    labelSurface();
  }, [ariaLabel]);
  // 段落聚焦/打字机开关变化时立即重算；滚动中暂停段落聚焦变淡（停顿后恢复）
  useEffect(() => {
    assistRef.current?.sync(typewriter, paragraphFocus);
  }, [paragraphFocus, typewriter]);
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      assistRef.current?.onScroll();
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const view = editorRef.current?.action((c) => c.get(editorViewCtx));
        if (view) reposition(view);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      assistRef.current?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useImperativeHandle(ref, () => ({
    focus: () => editorRef.current?.action((ctx) => ctx.get(editorViewCtx).focus()),
    focusStart: () => focusEditorStart(editorRef.current),
    focusAtCoords: (x, y) => focusEditorAtCoords(editorRef.current, x, y),
    getMarkdown: () => {
      const editor = editorRef.current;
      if (!editor) return initial;
      return editor.action((ctx) => {
        const state = ctx.get(editorStateCtx);
        return normalizeCalloutMarkers(ctx.get(documentSerializerCtx)(state.doc, markdownSourceKey.getState(state)));
      });
    },
    format: (kind) => markActions.onFormat(kind),
    block: (kind) => runBlock(kind),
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
    getActiveLink: () => {
      const editor = editorRef.current;
      if (!editor) return '';
      return editor.action((ctx) => {
        const state = ctx.get(editorStateCtx);
        const marks = state.selection.$from.marks();
        const mark = marks.find((m) => m.type.name === 'link') ?? state.storedMarks?.find((m) => m.type.name === 'link');
        const href = mark?.attrs.href;
        return typeof href === 'string' ? href : '';
      });
    },
    isInCodeBlock: () => {
      const editor = editorRef.current;
      if (!editor) return false;
      return editor.action((ctx) => ctx.get(editorStateCtx).selection.$from.parent.type.name === 'code_block');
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
    insertPlainText: (text) => {
      const editor = editorRef.current;
      if (!editor || text.length === 0) return;
      editor.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        view.focus();
        view.pasteText(text);
        assistRef.current?.schedule();
      });
    },
    closeSlash: () => {
      slashMenu.close(true);
      const hadStyleMenu = styleMenuOpenRef.current;
      styleMenuCloseRef.current?.();
      blockHandleRef.current?.close();
      if (hadStyleMenu) focusView();
    },
    search: (query, opts) => {
      const session = findRef.current!;
      if (!editorRef.current) return session.search(null, query, opts);
      const res = session.search(editorRef.current, query, opts);
      assistRef.current?.schedule();
      return res;
    },
    next: (direction) => {
      const res = findRef.current!.next(editorRef.current, direction);
      if (res.total > 0) assistRef.current?.schedule();
      return res;
    },
    replaceCurrent: (replacement) => findRef.current!.replaceCurrent(editorRef.current, replacement),
    replaceAll: (replacement) => findRef.current!.replaceAll(editorRef.current, replacement),
  }));
  return (
    <div
      className="docs-wysiwyg"
      onCopyCapture={(e) => handleProseCopy(editorRef.current, e.nativeEvent)}
      onKeyDown={(e) => assistRef.current?.onKeyDown(e.nativeEvent)}
      onPaste={() => assistRef.current?.onPaste()}
      onWheelCapture={() => assistRef.current?.onWheel()}
      onCompositionStart={() => assistRef.current?.composing(true)}
      onCompositionEnd={() => assistRef.current?.composing(false)}
    >
      <div className="docs-wysiwyg-surface docs-body" ref={hostRef} aria-label={ariaLabel} data-docs-wysiwyg />
      <WysiwygOverlays
        view={view}
        title={ariaLabel}
        blockHandleRef={blockHandleRef}
        serializeBlock={serializeBlock}
        onRequestImage={() => requestImageRef.current?.()}
        onRequestPicker={(kind) => requestPickerRef.current?.(kind)}
        onOverlayChange={blockOverlayRef.current}
        slash={slashMenu.slash.open ? slashMenu.slash : null}
        slashItems={slashMenu.slashItems}
        onSlashPick={slashMenu.applySlash}
        bar={bar}
        block={toolbar.block}
        marks={toolbar}
        onBlock={runTurnSelection}
        {...markActions}
        onLink={() => linkRef.current?.()}
        onAskAi={onAskSelection ? () => askSelectionFromView(editorRef.current?.action((c) => c.get(editorViewCtx)) ?? null, clearBar, onAskSelection) : undefined}
        onStyleMenuChange={styleOverlayRef.current}
        styleCloseRef={styleMenuCloseRef}
      />
    </div>
  );
});