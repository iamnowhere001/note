/** 编辑态提示块（M88-05）：识别 GFM `> [!TYPE]` 并渲染与阅读态一致的 aside / 类型标签；编辑正文与源 Markdown 不变。 */
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { Plugin, PluginKey, type EditorState } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet, type NodeView } from '@milkdown/kit/prose/view';
import { CALLOUT_LABELS, calloutKindOfText, calloutMarker, type CalloutKind } from '../../../domain/docs/callout.ts';

function kindOf(node: ProseNode): CalloutKind | null {
  if (node.type.name !== 'blockquote') return null;
  const first = node.firstChild;
  if (!first || first.type.name !== 'paragraph') return null;
  return calloutKindOfText(first.textContent ?? '');
}

function applyKind(dom: HTMLElement, label: HTMLElement, kind: CalloutKind): void {
  dom.className = `docs-callout docs-callout-${kind}`;
  dom.setAttribute('data-callout', kind);
  dom.setAttribute('aria-label', CALLOUT_LABELS[kind]);
  label.textContent = CALLOUT_LABELS[kind];
}

export function createBlockquoteNodeView(node: ProseNode): NodeView {
  const kind = kindOf(node);
  if (kind === null) {
    const dom = document.createElement('blockquote');
    return {
      dom,
      contentDOM: dom,
      update: (next) => next.type.name === 'blockquote' && kindOf(next) === null,
    };
  }
  const dom = document.createElement('aside');
  const label = document.createElement('div');
  label.className = 'docs-callout-label';
  label.contentEditable = 'false';
  const contentDOM = document.createElement('div');
  contentDOM.className = 'docs-callout-body';
  dom.append(label, contentDOM);
  applyKind(dom, label, kind);
  return {
    dom,
    contentDOM,
    ignoreMutation: (mutation) => !contentDOM.contains(mutation.target),
    update: (next) => {
      if (next.type.name !== 'blockquote') return false;
      const nextKind = kindOf(next);
      if (nextKind === null) return false;
      applyKind(dom, label, nextKind);
      return true;
    },
  };
}

/** 隐藏首段 `[!TYPE]` 标记（仅装饰、不改文档内容），editorSupport 已放行提示块 */
export function createCalloutMarkerPlugin(): Plugin {
  return new Plugin({
    key: new PluginKey('docsCalloutMarker'),
    props: {
      decorations(state: EditorState) {
        const decos: Decoration[] = [];
        state.doc.descendants((node, pos) => {
          if (node.type.name !== 'blockquote') return true;
          const first = node.firstChild;
          if (!first || first.type.name !== 'paragraph') return;
          const marker = calloutMarker(first.textContent ?? '');
          if (!marker) return;
          const from = pos + 2;
          const to = from + marker.length;
          if (to <= pos + 1 + first.nodeSize) decos.push(Decoration.inline(from, to, { class: 'docs-callout-marker' }));
        });
        return DecorationSet.create(state.doc, decos);
      },
    },
  });
}
