/** 文档阅读器（M67-01）：Markdown → mdast → React 映射；零 dangerouslySetInnerHTML。 */
import { memo, useMemo, type ReactNode } from 'react';
import { parseDoc } from './parse.ts';
import type { ParsedDoc } from './parse.ts';
import { Blocks } from './MarkdownBlocks.tsx';
import type { RenderCtx } from './context.ts';

export interface MarkdownProps {
  content: string;
  /** 复用已解析结果（含 TOC），不传则按内容解析并缓存 */
  parsed?: ParsedDoc;
  onOpenNote?: (id: string) => void;
  resolveDocHref?: (id: string, slug: string | null) => string | null;
  noteRefState?: (id: string) => 'ok' | 'missing';
  renderNoteEmbed?: (id: string, label: string) => ReactNode;
  className?: string;
}

function MarkdownInner({ content, parsed: external, onOpenNote, resolveDocHref, noteRefState, renderNoteEmbed, className }: MarkdownProps) {
  const parsed = useMemo(() => external ?? parseDoc(content), [content, external]);
  const ctx = useMemo<RenderCtx>(
    () => ({
      headingIds: parsed.headingIds,
      definitions: parsed.definitions,
      footnotes: parsed.footnotes,
      onOpenNote,
      resolveDocHref,
      noteRefState,
      renderNoteEmbed,
    }),
    [parsed, onOpenNote, resolveDocHref, noteRefState, renderNoteEmbed],
  );
  return (
    <div className={className ? `docs-body ${className}` : 'docs-body'}>
      <Blocks nodes={parsed.tree.children ?? []} ctx={ctx} />
    </div>
  );
}

/** 正文节点树大：父级因本地状态重渲染时，props 未变直接跳过整篇协调 */
export const Markdown = memo(MarkdownInner);
