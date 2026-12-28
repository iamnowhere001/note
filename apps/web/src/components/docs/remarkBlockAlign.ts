/** 块级对齐 remark 插件（ADR-0063）：把段落 / 标题末尾的 `<!--align:…-->` 剥离为 mdast `blockAlign`，独立标记行还原为空段落。 */
import type { Root } from 'mdast';
import type { Processor } from 'unified';
import { parseAlignMarker, type StoredBlockAlign } from '../../domain/docs/blockAlign.ts';

interface MdNode {
  type: string;
  value?: string;
  blockAlign?: StoredBlockAlign;
  children?: MdNode[];
  [key: string]: unknown;
}

const ALIGNABLE = new Set(['paragraph', 'heading']);

function standaloneAlignParagraph(node: MdNode): MdNode | null {
  if (node.type !== 'html' || typeof node.value !== 'string') return null;
  const align = parseAlignMarker(node.value);
  if (!align) return null;
  return { type: 'paragraph', blockAlign: align, children: [] };
}

function transformNode(node: MdNode): void {
  if (!Array.isArray(node.children)) return;
  // 独立标记行（块容器直接子节点）解析为空的对齐段落；段落 / 标题内的 html 是行内节点，不在此处理
  if (!ALIGNABLE.has(node.type)) {
    node.children = node.children.map((child) => standaloneAlignParagraph(child) ?? child);
  }
  if (ALIGNABLE.has(node.type)) {
    const children = node.children;
    const last = children[children.length - 1];
    if (last?.type === 'html' && typeof last.value === 'string') {
      const align = parseAlignMarker(last.value);
      if (align) {
        node.blockAlign = align;
        node.children = children.slice(0, -1);
      }
    }
  }
  for (const child of node.children) transformNode(child);
}

/** remark 插件：解析转换（阅读管线与 Milkdown 编辑器共用）；非法 / 非末尾标记原样保留 */
export function remarkBlockAlign(this: Processor): (tree: Root) => void {
  return (tree: Root) => {
    transformNode(tree as unknown as MdNode);
  };
}
