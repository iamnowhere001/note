/** 编辑态节点视图注册（M88-05）：图片 / 卡片嵌入、代码块、提示块与表格统一挂载，避免主组件膨胀。 */
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import type { EditorView, NodeView } from '@milkdown/kit/prose/view';
import { createImageNodeView, type ImageViewLinkContext } from './attachmentImageView.ts';
import { createBlockquoteNodeView } from './blockquoteCallout.ts';
import { createCodeBlockNodeView } from './CodeBlockView.ts';
import { createTableNodeView } from './tableNodeView.ts';

type ViewFactory = (node: ProseNode, view: EditorView, getPos: () => number | undefined) => NodeView;

export function createWysiwygNodeViews(linkCtx: ImageViewLinkContext): Array<[string, ViewFactory]> {
  return [
    ['image', (node, view, getPos) => createImageNodeView(node, view, getPos, linkCtx)],
    ['code_block', (node) => createCodeBlockNodeView(node)],
    ['blockquote', (node) => createBlockquoteNodeView(node)],
    ['table', () => createTableNodeView()],
  ];
}
