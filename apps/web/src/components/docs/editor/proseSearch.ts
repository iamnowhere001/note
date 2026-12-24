/** ProseMirror 文本查找（M68-02）：按文本节点收集命中并选中滚动。 */
import type { Editor } from '@milkdown/kit/core';
import { editorViewCtx } from '@milkdown/kit/core';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { TextSelection } from '@milkdown/kit/prose/state';
import type { FindOptions } from '../../../domain/docs/findReplace.ts';

export interface Hit {
  from: number;
  to: number;
}

export function collectHits(doc: ProseNode, query: string, opts?: FindOptions): Hit[] {
  if (query.length === 0) return [];
  const q = opts?.caseSensitive ? query : query.toLowerCase();
  const out: Hit[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const hay = opts?.caseSensitive ? node.text : node.text.toLowerCase();
    let from = 0;
    while (from <= hay.length - q.length) {
      const idx = hay.indexOf(q, from);
      if (idx < 0) break;
      out.push({ from: pos + idx, to: pos + idx + query.length });
      from = idx + Math.max(1, q.length);
    }
  });
  return out;
}

export function selectHit(editor: Editor | null, hit: Hit | undefined): void {
  if (!editor || !hit) return;
  editor.action((ctx) => {
    const view = ctx.get(editorViewCtx);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, hit.from, hit.to)).scrollIntoView());
  });
}
