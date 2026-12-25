/** 编辑态坐标落焦（M88-06）：按点击视口坐标定位最近文档位置，找不到落文首。 */
import { editorViewCtx, type Editor } from '@milkdown/kit/core';
import { TextSelection } from '@milkdown/kit/prose/state';

export function focusEditorAtCoords(editor: Editor | null, x: number, y: number): void {
  editor?.action((ctx) => {
    const view = ctx.get(editorViewCtx);
    const hit = view.posAtCoords({ left: x, top: y });
    if (hit) {
      const pos = Math.max(0, Math.min(hit.pos, view.state.doc.content.size));
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos))));
    } else {
      view.dispatch(view.state.tr.setSelection(TextSelection.atStart(view.state.doc)));
    }
    view.focus();
  });
}

export function focusEditorStart(editor: Editor | null): void {
  editor?.action((ctx) => {
    const view = ctx.get(editorViewCtx);
    view.dispatch(view.state.tr.setSelection(TextSelection.atStart(view.state.doc)).scrollIntoView());
    view.focus();
  });
}
