/** Milkdown 图片节点视图（M68-03 / M88-04）：attachment: 走本地附件加载与失败重试；外链点击后加载；note: 走只读卡片嵌入摘要；data: 拒绝。 */
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { LocalNote } from '@note/sync';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { NodeSelection } from '@milkdown/kit/prose/state';
import type { EditorView, NodeView } from '@milkdown/kit/prose/view';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { classifyImage } from '../../../domain/docs/markdown.ts';
import { loadAttachmentUrl } from '../../../store/attachments.ts';
import { NoteEmbed } from '../NoteEmbed.tsx';

export interface ImageViewLinkContext {
  getNote(id: string): LocalNote | null;
  embedRefresh: Set<() => void>;
}

function imageEl(src: string, alt: string): HTMLImageElement {
  const img = document.createElement('img');
  img.className = 'docs-image-el';
  img.src = src;
  img.alt = alt;
  img.loading = 'lazy';
  img.decoding = 'async';
  return img;
}

function placeholder(text: string, onClick?: () => void): HTMLElement {
  const el = document.createElement(onClick ? 'button' : 'span');
  el.className = 'docs-image-placeholder';
  if (onClick) {
    el.setAttribute('type', 'button');
    (el as HTMLButtonElement).addEventListener('mousedown', (e) => e.preventDefault());
    el.addEventListener('click', onClick);
  } else {
    el.setAttribute('role', 'status');
  }
  el.textContent = text;
  return el;
}

function createNoteEmbedView(
  node: ProseNode,
  view: EditorView | undefined,
  getPos: (() => number | undefined) | undefined,
  ctx: ImageViewLinkContext,
): NodeView {
  const src = String(node.attrs.src ?? '').trim();
  const id = src.slice('note:'.length).trim();
  const label = String(node.attrs.alt ?? '');
  const dom = document.createElement('div');
  dom.className = 'docs-image docs-note-embed-node';
  dom.contentEditable = 'false';
  const root = createRoot(dom);
  const render = () => {
    root.render(createElement(NoteEmbed, { noteId: id, label, note: id ? ctx.getNote(id) : null, readOnly: true }));
  };
  render();
  ctx.embedRefresh.add(render);
  const onDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const pos = getPos?.();
    if (!view || typeof pos !== 'number' || !view.state.doc.nodeAt(pos)) return;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    view.focus();
  };
  dom.addEventListener('mousedown', onDown);
  return {
    dom,
    ignoreMutation: () => true,
    selectNode: () => dom.classList.add('is-selected'),
    deselectNode: () => dom.classList.remove('is-selected'),
    update: (next) => next.type.name === 'image' && next.attrs.src === node.attrs.src && next.attrs.alt === node.attrs.alt,
    destroy: () => {
      ctx.embedRefresh.delete(render);
      dom.removeEventListener('mousedown', onDown);
      root.unmount();
    },
  };
}

export function createImageNodeView(
  node: ProseNode,
  view?: EditorView,
  getPos?: () => number | undefined,
  linkCtx?: ImageViewLinkContext,
): NodeView {
  const rawSrc = String(node.attrs.src ?? '');
  if (rawSrc.trim().toLowerCase().startsWith('note:')) {
    if (linkCtx) return createNoteEmbedView(node, view, getPos, linkCtx);
    const fallback = document.createElement('div');
    fallback.className = 'docs-image docs-note-embed-node docs-note-embed is-missing';
    fallback.contentEditable = 'false';
    fallback.textContent = DOCS_COPY.noteCardDeleted;
    return { dom: fallback, ignoreMutation: () => true };
  }
  const src = rawSrc;
  const alt = String(node.attrs.alt ?? '');
  const dom = document.createElement('span');
  dom.className = 'docs-image';
  dom.setAttribute('contenteditable', 'false');
  const info = classifyImage(src);
  let alive = true;

  const loadAttachment = (id: string) => {
    dom.replaceChildren(placeholder(DOCS_COPY.imageLoading));
    loadAttachmentUrl(id, 'orig')
      .then((url) => {
        if (alive) dom.replaceChildren(imageEl(url, alt));
      })
      .catch(() => {
        if (alive) dom.replaceChildren(placeholder(DOCS_COPY.imageLoadFailed, () => loadAttachment(id)));
      });
  };

  if (info.kind === 'attachment') {
    loadAttachment(info.id);
  } else if (info.kind === 'external') {
    dom.replaceChildren(
      placeholder(DOCS_COPY.imageExternal(info.domain), () => {
        const img = imageEl(info.href, alt);
        img.referrerPolicy = 'no-referrer';
        dom.replaceChildren(img);
      }),
    );
  } else {
    dom.replaceChildren(placeholder(alt || DOCS_COPY.imageRejected));
  }

  return {
    dom,
    ignoreMutation: () => true,
    update: (next) => next.type.name === 'image' && next.attrs.src === node.attrs.src && next.attrs.alt === node.attrs.alt,
    destroy: () => {
      alive = false;
    },
  };
}
