/** 编辑态代码块节点视图（M88-05）：与阅读态 CodeBlock 对齐的语言标签、复制按钮与纯代码复制；无语言省略标签。 */
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import type { NodeView } from '@milkdown/kit/prose/view';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { copyCodeText } from '../CodeBlock.tsx';

function applyLanguage(langEl: HTMLSpanElement, head: HTMLElement, copyEl: HTMLElement, language: string): void {
  const value = language.trim();
  if (value.length > 0) {
    langEl.textContent = value;
    if (!langEl.isConnected) head.insertBefore(langEl, copyEl);
    head.classList.remove('is-langless');
  } else {
    langEl.remove();
    head.classList.add('is-langless');
  }
}

export function createCodeBlockNodeView(node: ProseNode): NodeView {
  let current = node;
  const figure = document.createElement('figure');
  figure.className = 'docs-code docs-code-editor';
  const head = document.createElement('figcaption');
  head.className = 'docs-code-head';
  head.contentEditable = 'false';
  const langEl = document.createElement('span');
  langEl.className = 'docs-code-lang';
  const copyEl = document.createElement('button');
  copyEl.type = 'button';
  copyEl.className = 'docs-code-copy';
  copyEl.setAttribute('aria-label', DOCS_COPY.codeCopyLabel);
  copyEl.textContent = DOCS_COPY.codeCopy;
  const statusEl = document.createElement('span');
  statusEl.className = 'docs-code-status';
  statusEl.setAttribute('role', 'status');
  head.append(langEl, copyEl, statusEl);
  const pre = document.createElement('pre');
  pre.className = 'docs-code-pre';
  const code = document.createElement('code');
  code.className = 'docs-code-editor-code';
  pre.appendChild(code);
  figure.append(head, pre);
  applyLanguage(langEl, head, copyEl, String(node.attrs.language ?? ''));

  let timer = 0;
  const clearTimer = () => {
    if (timer !== 0) {
      window.clearTimeout(timer);
      timer = 0;
    }
  };
  copyEl.addEventListener('mousedown', (e) => e.preventDefault());
  copyEl.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void copyCodeText(current.textContent).then(
      () => {
        statusEl.textContent = DOCS_COPY.codeCopied;
        clearTimer();
        timer = window.setTimeout(() => {
          timer = 0;
          statusEl.textContent = '';
        }, 2000);
      },
      () => {
        statusEl.textContent = '';
      },
    );
  });

  return {
    dom: figure,
    contentDOM: code,
    stopEvent: (event) => {
      const target = event.target;
      return !(target instanceof Node && code.contains(target));
    },
    ignoreMutation: (mutation) => !(mutation.target instanceof Node && code.contains(mutation.target)),
    update: (next) => {
      if (next.type.name !== 'code_block') return false;
      current = next;
      applyLanguage(langEl, head, copyEl, String(next.attrs.language ?? ''));
      return true;
    },
    destroy: clearTimer,
  };
}
