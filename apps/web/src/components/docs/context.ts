/** 文档阅读渲染上下文（M67-01）：解析产物与站内跳转回调；不持有 DOM 或存储。 */
import type { ReactNode } from 'react';
import type { MdNode } from './parse.ts';

export interface DefinitionInfo {
  url: string;
  title: string | null;
}

export interface RenderCtx {
  headingIds: Map<MdNode, string>;
  definitions: Map<string, DefinitionInfo>;
  footnotes: Map<string, number>;
  onOpenNote?: (id: string) => void;
  /** 返回目标文档的 hash 链接；null 表示目标不存在（破链降级） */
  resolveDocHref?: (id: string, slug: string | null) => string | null;
  /** M67-02：卡片引用实时状态（ok / missing）与块嵌入渲染 */
  noteRefState?: (id: string) => 'ok' | 'missing';
  renderNoteEmbed?: (id: string, label: string) => ReactNode;
}

export function inlineNodes(node: MdNode): MdNode[] {
  return Array.isArray(node.children) ? node.children : [];
}