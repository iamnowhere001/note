/** WysiwygEditor 的命令式句柄（M151-01 拆出）：焦点、格式、对齐、块 / 查找等操作统一经此暴露。 */
import { useImperativeHandle, type ForwardedRef, type RefObject } from 'react';
import {
  documentSerializerCtx,
  editorStateCtx,
  editorViewCtx,
  markdownSourceKey,
  parserCtx,
  type Editor,
} from '@milkdown/kit/core';
import { removeLinkCommand, setLinkCommand } from '@milkdown/kit/preset/commonmark';
import { Slice } from '@milkdown/kit/prose/model';
import { normalizeCalloutMarkers } from '../../../domain/docs/callout.ts';
import type { BlockAlign } from '../../../domain/docs/blockAlign.ts';
import type { FindOptions } from '../../../domain/docs/findReplace.ts';
import type { InlineFormat } from '../../../domain/docs/toolbar.ts';
import type { BlockHandleHandle } from './BlockHandle.tsx';
import type { BlockCommandKind } from './blockCommands.ts';
import { runEditorCommand, type EditorCommandKind } from './editorCommands.ts';
import { focusEditorAtCoords, focusEditorStart } from './editorCaret.ts';
import type { InlineMarkActions } from './inlineMarkActions.ts';
import type { ProseFindSession } from './proseFindSession.ts';
import type { WritingAssist } from './writingAssist.ts';
import type { useSlashMenu } from './useSlashMenu.ts';

export interface WysiwygHandle {
  focus(): void;
  focusStart(): void;
  focusAtCoords(x: number, y: number): void;
  getMarkdown(): string;
  format(kind: InlineFormat): void;
  align(align: BlockAlign): void;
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

interface HandleDeps {
  editorRef: RefObject<Editor | null>;
  initial: string;
  markActions: InlineMarkActions;
  alignActions: { onAlign: (align: BlockAlign) => void };
  runBlock: (kind: BlockCommandKind) => void;
  slashMenu: ReturnType<typeof useSlashMenu>;
  styleMenuCloseRef: RefObject<(() => void) | null>;
  styleMenuOpenRef: RefObject<boolean>;
  blockHandleRef: RefObject<BlockHandleHandle | null>;
  findRef: RefObject<ProseFindSession | null>;
  assistRef: RefObject<WritingAssist | null>;
  focusView: () => void;
}

export function useWysiwygHandle(ref: ForwardedRef<WysiwygHandle>, deps: HandleDeps): void {
  const {
    editorRef,
    initial,
    markActions,
    alignActions,
    runBlock,
    slashMenu,
    styleMenuCloseRef,
    styleMenuOpenRef,
    blockHandleRef,
    findRef,
    assistRef,
    focusView,
  } = deps;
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
    align: (align) => alignActions.onAlign(align),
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
}
