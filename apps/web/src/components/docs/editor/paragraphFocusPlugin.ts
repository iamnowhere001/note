/** 段落聚焦 ProseMirror 插件（M68-04）：控制对象由编辑器助手共享，状态变化后 dispatch 空事务即可重算装饰。 */
import { Plugin, PluginKey } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet } from '@milkdown/kit/prose/view';
import { dimBlockIndices, type ParaFocusControl, type ParaFocusState } from './paragraphFocusDom.ts';

export const paraFocusKey = new PluginKey('docsParagraphFocus');

export function createParagraphFocusPlugin(control: ParaFocusControl): Plugin {
  return new Plugin({
    key: paraFocusKey,
    props: {
      decorations(state) {
        const { total, dim } = dimBlockIndices(state as unknown as ParaFocusState, control);
        if (dim.length === 0) return null;
        const want = new Set(dim);
        const decos: Decoration[] = [];
        let pos = 0;
        for (let i = 0; i < total; i += 1) {
          const node = state.doc.child(i);
          if (want.has(i)) decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'docs-dim-block' }));
          pos += node.nodeSize;
        }
        return DecorationSet.create(state.doc, decos);
      },
    },
  });
}
