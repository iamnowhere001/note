/** 搜索浮层「文档」分组：知识库图标 + 名称、文档标题、去 Markdown 命中片段（ADR-0050）。 */
import { docSnippet } from '@note/core';
import type { LocalDoc, LocalKb } from '@note/sync';
import { COPY } from '../../design/copy.ts';
import { Highlighted } from './SearchHighlighted.tsx';

export interface DocSearchHitView {
  doc: LocalDoc;
  kb: LocalKb;
  score: number;
}

interface Props {
  hits: DocSearchHitView[];
  terms: string[];
  onOpen: (kbId: string, docId: string) => void;
}

export function SearchDocsGroup({ hits, terms, onOpen }: Props) {
  if (hits.length === 0) return null;
  return (
    <section className="search-doc-group" aria-label={COPY.searchDocsGroup}>
      <p className="px-3.5 pt-1 pb-1.5 text-[11px] tracking-[0.12em] text-[var(--ink-muted)]">{COPY.searchDocsGroup}</p>
      <ul id="search-doc-list">
        {hits.slice(0, 20).map(({ doc, kb }) => {
          const snippet = docSnippet(doc.content, terms);
          return (
            <li key={doc.id}>
              <button
                type="button"
                data-doc-id={doc.id}
                onClick={() => onOpen(kb.id, doc.id)}
                className="result-item"
              >
                <span className="block text-[11.5px] leading-5 text-[var(--ink-muted)]">
                  {kb.icon ?? '📄'} {kb.title}
                </span>
                <span className="block font-medium text-[var(--ink)]">{doc.title}</span>
                {snippet.length > 0 && (
                  <span className="line-clamp-2 block text-[12.5px] leading-6 text-[var(--ink-muted)]">
                    <Highlighted content={snippet} terms={terms} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
