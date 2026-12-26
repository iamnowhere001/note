/** 编辑器中文标点强调兼容：Milkdown 自带 remarkCjkFriendlyPlugin，但其序列化在缺少 children 的节点（如空表格单元格）上会抛错，这里包一层兜底。 */
import { $remark } from '@milkdown/kit/utils';
import type { Processor } from 'unified';

type MarkdownHandler = (node: MdastLike, parent: unknown, state: unknown, info: unknown) => unknown;

interface MdastLike {
  type?: string;
  value?: string;
  children?: MdastLike[];
}

interface ToMarkdownExtension {
  handlers?: Record<string, MarkdownHandler>;
  extensions?: ToMarkdownExtension[];
}

/** 会被 mdast-util-to-markdown 调 containerPhrasing 的节点类型（cjk-friendly 的 containerPhrasing 直接读 node.children.length） */
const GUARDED_TYPES = ['root', 'paragraph', 'heading', 'strong', 'emphasis', 'table', 'tableCell'];

/** 按 mdast-util-to-markdown 的合并顺序（先子扩展、后自身 handlers、后注册覆盖先注册）取最终生效的处理器 */
function findLastHandler(extensions: ToMarkdownExtension[], type: string): MarkdownHandler | undefined {
  let found: MarkdownHandler | undefined;
  for (const extension of extensions) {
    if (extension.extensions) found = findLastHandler(extension.extensions, type) ?? found;
    const handler = extension.handlers?.[type];
    if (handler) found = handler;
  }
  return found;
}

/** 表格行处理器直接调用单元格处理器，绕过了 state.handlers，这里把整棵表格里的空单元格补上 children */
function fillTableCells(node: MdastLike): void {
  for (const child of node.children ?? []) {
    if (child.type === 'tableCell' && child.children === undefined) child.children = [];
    if (child.type === 'table' || child.type === 'tableRow' || child.type === 'tableCell') fillTableCells(child);
  }
}

function remarkCjkNodeGuard(this: Processor): void {
  const data = this.data() as { toMarkdownExtensions?: ToMarkdownExtension[] };
  const extensions = (data.toMarkdownExtensions ??= []);
  const handlers: Record<string, MarkdownHandler> = {};
  for (const type of GUARDED_TYPES) {
    const original = findLastHandler(extensions, type);
    if (!original) continue;
    handlers[type] = (node, parent, state, info) => {
      node.children ??= [];
      if (type === 'table') fillTableCells(node);
      return original(node, parent, state, info);
    };
  }
  if (Object.keys(handlers).length > 0) extensions.push({ handlers });
}

export const remarkCjkNodeGuardPlugin = $remark('remarkCjkNodeGuard', () => remarkCjkNodeGuard);
