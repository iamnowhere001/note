/** Milkdown 图片节点视图（M68-03）：attachment: 走本地附件加载与失败重试；外链点击后加载；data: 拒绝。 */
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import type { NodeView } from '@milkdown/kit/prose/view';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { classifyImage } from '../../../domain/docs/markdown.ts';
import { loadAttachmentUrl } from '../../../store/attachments.ts';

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

export function createImageNodeView(node: ProseNode): NodeView {
  const dom = document.createElement('span');
  dom.className = 'docs-image';
  dom.setAttribute('contenteditable', 'false');
  const src = String(node.attrs.src ?? '');
  const alt = String(node.attrs.alt ?? '');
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
