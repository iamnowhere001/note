/** 编辑态文末追加 Markdown（M104-08 要点插入）：走 ProseMirror 事务插入，入撤销栈可 ⌘Z；不替换选区 */
import type { Editor } from '@milkdown/kit/core';
import { editorViewCtx, parserCtx } from '@milkdown/kit/core';

export function appendMarkdownAtEnd(editor: Editor, markdown: string): boolean {
  let appended = false;
  editor.action((ctx) => {
    const view = ctx.get(editorViewCtx);
    const parsed = ctx.get(parserCtx)(markdown);
    if (parsed.content.size === 0) return;
    view.dispatch(view.state.tr.insert(view.state.doc.content.size, parsed.content).scrollIntoView());
    view.focus();
    appended = true;
  });
  return appended;
}
