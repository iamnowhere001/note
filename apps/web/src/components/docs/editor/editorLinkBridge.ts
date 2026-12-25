/** 编辑态引用桥（M88-04）：把 DocPage 的本地 notes / docs 解析器接到 ProseMirror 装饰插件与卡片嵌入视图。 */
import { useEffect, useRef, type RefObject } from 'react';
import { editorViewCtx, type Editor } from '@milkdown/kit/core';
import type { Plugin } from '@milkdown/kit/prose/state';
import type { EditorRefLinks } from './refLinks.ts';
import { createProseLinkPlugin, type LinkContext } from './proseLinkPlugin.ts';

export interface EditorLinkBridge {
  ctx: LinkContext;
  plugin: Plugin;
}

export function useEditorLinkBridge(refLinks: EditorRefLinks | undefined, editorRef: RefObject<Editor | null>): EditorLinkBridge {
  const ctxRef = useRef<LinkContext | null>(null);
  if (ctxRef.current === null) {
    ctxRef.current = {
      getNote: () => null,
      noteState: () => 'missing',
      resolveDocHref: () => null,
      resolveDocTitle: () => null,
      embedRefresh: new Set<() => void>(),
    };
  }
  const ctx = ctxRef.current;
  ctx.getNote = (id) => refLinks?.noteById.get(id) ?? null;
  ctx.noteState = (id) => {
    const note = ctx.getNote(id);
    return note && note.deletedAt === null ? 'ok' : 'missing';
  };
  ctx.resolveDocHref = (id, slug) => refLinks?.resolveDocHref(id, slug) ?? null;
  ctx.resolveDocTitle = (id) => refLinks?.resolveDocTitle(id) ?? null;
  ctx.onOpenNote = refLinks?.onOpenNote;
  ctx.onOpenDoc = refLinks?.onOpenDoc;

  const pluginRef = useRef<Plugin | null>(null);
  if (pluginRef.current === null) pluginRef.current = createProseLinkPlugin(ctx);

  useEffect(() => {
    ctx.embedRefresh.forEach((refresh) => refresh());
    const view = editorRef.current?.action((c) => c.get(editorViewCtx));
    if (view) view.dispatch(view.state.tr);
  }, [
    ctx,
    editorRef,
    refLinks?.noteById,
    refLinks?.resolveDocHref,
    refLinks?.resolveDocTitle,
    refLinks?.onOpenNote,
    refLinks?.onOpenDoc,
  ]);

  return { ctx, plugin: pluginRef.current };
}
