/** 编辑器复制适配（M88-02 从 WysiwygEditor 拆出）：选区转 Markdown 并写 Markdown / HTML / 站内 MIME，代码块交回默认复制。 */
import type { Editor } from '@milkdown/kit/core';
import { editorViewCtx } from '@milkdown/kit/core';
import { convertPaste } from '../../../domain/docs/paste.ts';
import { handleCopyEvent } from './pasteController.ts';

export function handleProseCopy(editor: Editor | null, event: ClipboardEvent): void {
  const target = event.target as Node | null;
  const el = target instanceof Element ? target : target?.parentElement ?? null;
  if (!el?.closest('.ProseMirror') || !editor) return;
  try {
    const markdown = editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const sel = view.state.selection;
      // 代码块内交回 ProseMirror 默认复制（保留纯代码与 pre/code）
      if (sel.empty || sel.$from.parent.type.name === 'code_block') return '';
      const { dom } = view.serializeForClipboard(sel.content());
      const html = (dom as HTMLElement).innerHTML;
      return convertPaste({ html, text: '' }).markdown;
    });
    if (markdown.length > 0 && handleCopyEvent(event, markdown)) event.stopPropagation();
  } catch {
    // 转换失败时回退 ProseMirror 默认复制
  }
}
