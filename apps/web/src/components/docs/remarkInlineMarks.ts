/** 行内格式白名单 remark 插件（ADR-0057）：把成对的 <u> / <span style="color|background-color"> 转成 mdast 行内节点，并注册回写处理器。 */
import type { Root } from 'mdast';
import type { Processor } from 'unified';
import {
  inlineMarkCloseTag,
  inlineMarkOpenTag,
  normalizeHexColor,
  parseInlineMarkClose,
  parseInlineMarkOpen,
  type InlineMarkSpec,
  type InlineMarkType,
} from '../../domain/docs/inlineMarks.ts';

interface MdNode {
  type: string;
  value?: string;
  color?: string;
  children?: MdNode[];
  [key: string]: unknown;
}

interface Tracker {
  move(value: string): string;
  current(): Record<string, unknown>;
}

interface MdSerializeState {
  enter(type: string): () => void;
  createTracker(info: unknown): Tracker;
  containerPhrasing(node: MdNode, info: unknown): string;
}

type Handler = (node: MdNode, parent: unknown, state: MdSerializeState, info: unknown) => string;

interface ToMarkdownExtension {
  handlers?: Record<string, Handler>;
  extensions?: ToMarkdownExtension[];
}

interface Frame {
  tag: 'u' | 'span';
  spec: InlineMarkSpec;
  openNode: MdNode;
  children: MdNode[];
}

function wrapFrame(frame: Frame): MdNode {
  if (frame.spec.type === 'underline') return { type: 'underline', children: frame.children };
  return { type: frame.spec.type, color: frame.spec.color ?? '', children: frame.children };
}

/** 同一层子节点里按栈配对白名单标签；未闭合的标签原样回退为原始 HTML（不丢内容） */
function pairInline(children: MdNode[]): MdNode[] {
  const out: MdNode[] = [];
  const frames: Frame[] = [];
  const push = (node: MdNode): void => {
    const top = frames[frames.length - 1];
    (top ? top.children : out).push(node);
  };
  for (const child of children) {
    if (child.type === 'html' && typeof child.value === 'string') {
      const closeTag = parseInlineMarkClose(child.value);
      if (closeTag) {
        const top = frames[frames.length - 1];
        if (top && top.tag === closeTag) {
          frames.pop();
          push(wrapFrame(top));
          continue;
        }
      } else {
        const spec = parseInlineMarkOpen(child.value);
        if (spec) {
          frames.push({ tag: spec.type === 'underline' ? 'u' : 'span', spec, openNode: child, children: [] });
          continue;
        }
      }
    }
    push(child);
  }
  while (frames.length > 0) {
    const frame = frames.pop()!;
    const top = frames[frames.length - 1];
    (top ? top.children : out).push(frame.openNode, ...frame.children);
  }
  return out;
}

function transformNode(node: MdNode): void {
  if (!Array.isArray(node.children)) return;
  node.children = pairInline(node.children);
  for (const child of node.children) transformNode(child);
}

function handleInlineMark(node: MdNode, _parent: unknown, state: MdSerializeState, info: unknown): string {
  const type = node.type as InlineMarkType;
  const open = inlineMarkOpenTag(type, node.color);
  if (!open) return state.containerPhrasing(node, info);
  const close = inlineMarkCloseTag(type);
  const tracker = state.createTracker(info);
  const exit = state.enter('phrasing');
  let value = tracker.move(open);
  value += tracker.move(state.containerPhrasing(node, { before: value, after: close, ...tracker.current() }));
  value += tracker.move(close);
  exit();
  return value;
}

/** remark 插件：解析转换 + toMarkdown 处理器（阅读管线与 Milkdown 编辑器共用） */
export function remarkInlineMarks(this: Processor): (tree: Root) => void {
  const data = this.data() as { toMarkdownExtensions?: ToMarkdownExtension[] };
  const extensions = (data.toMarkdownExtensions ??= []);
  extensions.push({
    handlers: {
      underline: handleInlineMark,
      textColor: handleInlineMark,
      textBg: handleInlineMark,
    },
  });
  return (tree: Root) => {
    transformNode(tree as unknown as MdNode);
  };
}

/** 供序列化侧校验/归一 mdast 节点的颜色（read 渲染与测试复用） */
export function markColorOf(node: { color?: unknown }): string | null {
  return typeof node.color === 'string' ? normalizeHexColor(node.color) : null;
}

/** 从 mdast 行内节点还原 spec（Milkdown 解析与测试复用） */
export function parseMarkNode(node: { type: string; color?: unknown }): InlineMarkSpec | null {
  if (node.type === 'underline') return { type: 'underline' };
  if (node.type === 'textColor' || node.type === 'textBg') {
    const color = markColorOf(node);
    return color ? { type: node.type, color } : null;
  }
  return null;
}