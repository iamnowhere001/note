/** 斜杠菜单控制器（M71-03 / M88-01）：按行首 `/query` 打开、关键词过滤、底部翻转、键盘导航、外点/Esc 关闭后不弹回。 */
import { useEffect, useRef, useState } from 'react';
import { editorViewCtx, type Editor } from '@milkdown/kit/core';
import type { EditorState } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import { filterSlashItems, placeSlashMenu } from '../../../domain/docs/slashMenu.ts';
import { SLASH_ITEMS, type SlashItem, type SlashKind } from '../../../design/docsSlashItems.ts';
import type { RefPickerKind } from '../../../domain/docs/refPicker.ts';
import { applySlashKind, isPickerKind } from './insertCommands.ts';

export interface SlashState {
  open: boolean;
  query: string;
  x: number;
  y: number;
  active: number;
}

const CLOSED: SlashState = { open: false, query: '', x: 0, y: 0, active: 0 };
const SLASH_ROW_H = 32;
const SLASH_PAD_H = 12;
const SLASH_VIEWPORT_H_MAX = 280;
const SLASH_TOKEN = /^\/([\p{L}\p{N}]*)$/u;

export function slashMenuHeight(count: number): number {
  if (count === 0) return 48;
  return Math.min(count * SLASH_ROW_H + SLASH_PAD_H, SLASH_VIEWPORT_H_MAX);
}

interface Args {
  editorRef: { current: Editor | null };
  overlayRef: { current: ((open: boolean) => void) | undefined };
  requestImageRef: { current: (() => void) | undefined };
  requestPickerRef: { current: ((kind: RefPickerKind) => void) | undefined };
}

export function useSlashMenu({ editorRef, overlayRef, requestImageRef, requestPickerRef }: Args) {
  const slashRef = useRef<SlashState>(CLOSED);
  /** Esc/外点关闭后记住被放弃的 `/` 起始位置，继续输入同一词时不再弹回 */
  const dismissedRef = useRef(-1);
  const [slash, setSlash] = useState<SlashState>(CLOSED);
  const slashItems = filterSlashItems(SLASH_ITEMS, slash.query);
  const applyRef = useRef<(kind: SlashKind) => void>(() => {});

  const updateSlash = (next: SlashState) => {
    const was = slashRef.current.open;
    slashRef.current = next;
    setSlash(next);
    if (was !== next.open) overlayRef.current?.(next.open);
  };

  const close = (dismiss = false) => {
    if (!slashRef.current.open) return;
    if (dismiss) {
      const view = editorRef.current?.action((c) => c.get(editorViewCtx));
      if (view) dismissedRef.current = Math.max(0, view.state.selection.from - (slashRef.current.query.length + 1));
    }
    updateSlash(CLOSED);
  };

  const applySlash = (kind: SlashKind) => {
    const editor = editorRef.current;
    const cur = slashRef.current;
    if (!editor) return;
    const view = editor.action((ctx) => ctx.get(editorViewCtx));
    const pos = view.state.selection.from;
    const len = cur.query.length + 1;
    if (len <= pos) view.dispatch(view.state.tr.delete(pos - len, pos));
    updateSlash(CLOSED);
    applySlashKind(kind, {
      requestImage: () => requestImageRef.current?.(),
      requestPicker: (next) => requestPickerRef.current?.(next),
    });
    if (kind === 'image' || isPickerKind(kind)) return;
    editor.action((ctx) => {
      const v = ctx.get(editorViewCtx);
      v.dispatch(v.state.tr.scrollIntoView());
      v.focus();
    });
  };
  applyRef.current = applySlash;

  /** 正文每次变化后同步菜单：非空选区/非段落/输入法组合中关闭；行首 `/query` 打开并定位 */
  const syncFromState = (view: EditorView, state: EditorState) => {
    const sel = state.selection;
    if (!sel.empty) {
      dismissedRef.current = -1;
      close();
      return;
    }
    const parent = sel.$from.parent;
    if (view.composing) {
      close();
      return;
    }
    if (parent.type.name !== 'paragraph') {
      dismissedRef.current = -1;
      if (slashRef.current.open) close();
      return;
    }
    const before = parent.textBetween(0, sel.$from.parentOffset, '\n', '\n');
    const m = SLASH_TOKEN.exec(before);
    if (!m) {
      dismissedRef.current = -1;
      if (slashRef.current.open) close();
      return;
    }
    const query = m[1] ?? '';
    const tokenStart = sel.from - before.length;
    if (dismissedRef.current === tokenStart && !slashRef.current.open) return;
    dismissedRef.current = -1;
    const prev = slashRef.current;
    const items = filterSlashItems(SLASH_ITEMS, query);
    const sameQuery = prev.open && prev.query === query;
    const active = sameQuery && items.length > 0 ? Math.min(prev.active, items.length - 1) : 0;
    const coords = view.coordsAtPos(sel.from);
    const placed = placeSlashMenu(
      { x: coords.left, top: coords.top, bottom: coords.bottom },
      { width: 168, height: slashMenuHeight(items.length) },
      { width: window.innerWidth, height: window.innerHeight },
    );
    updateSlash({ open: true, query, x: placed.x, y: placed.y, active });
  };

  useEffect(() => {
    if (!slash.open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('.docs-slash-menu')) return;
      close(true);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slash.open]);

  // 键盘导航（捕获阶段，优先于文档快捷键）；Esc 由 DocEditor 的全局键盘统一处理
  useEffect(() => {
    if (!slash.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const items: readonly SlashItem[] = filterSlashItems(SLASH_ITEMS, slashRef.current.query);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (items.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        const cur = slashRef.current;
        const d = e.key === 'ArrowDown' ? 1 : -1;
        const active = (Math.min(cur.active, items.length - 1) + d + items.length) % items.length;
        updateSlash({ ...cur, active });
      } else if ((e.key === 'Enter' || e.key === 'Tab') && items.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        const item = items[Math.min(slashRef.current.active, items.length - 1)] ?? items[0]!;
        applyRef.current(item.kind);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slash.open]);

  return { slash, slashItems, slashRef, close, applySlash, syncFromState };
}