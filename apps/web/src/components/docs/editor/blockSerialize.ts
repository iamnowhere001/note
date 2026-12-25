/** 单块 Markdown 序列化与编辑器内选区块切换（M93-01）：不带上游 source 映射，直接按节点生成干净 Markdown。 */
import { documentSerializerCtx, editorStateCtx, editorViewCtx, type Editor } from '@milkdown/kit/core';
import type { EditorView } from '@milkdown/kit/prose/view';
import { normalizeCalloutMarkers } from '../../../domain/docs/callout.ts';
import type { ToolbarBlock } from '../../../domain/docs/toolbar.ts';
import { turnSelectionInto } from './blockTurnInto.ts';

export function serializeBlockMarkdown(editor: Editor | null, index: number): string {
  if (!editor) return '';
  return editor.action((ctx) => {
    const state = ctx.get(editorStateCtx);
    if (index < 0 || index >= state.doc.childCount) return '';
    const single = state.schema.topNodeType.create(null, state.doc.child(index));
    return normalizeCalloutMarkers(ctx.get(documentSerializerCtx)(single, null));
  });
}

/** 选区样式下拉：在选区上切换到列表 / 任务 / 引用 / 代码块等，需脱离嵌套的列表 / 引用后再套目标块 */
export function runTurnSelection(editor: Editor | null, kind: ToolbarBlock): void {
  editor?.action((ctx) => {
    const view: EditorView = ctx.get(editorViewCtx);
    turnSelectionInto(view, kind);
    view.focus();
  });
}
