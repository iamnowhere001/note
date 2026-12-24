/** 知识库目录页（M68-01 / 设计 §3.2）：前序展开、缩进最多 3 级、标题 · 更新时间、共 N 篇与空态。 */
import { useMemo } from 'react';
import type { LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash } from '../../app/router.ts';
import { tocRows } from '../../domain/docs/kbView.ts';
import { formatDocTime } from '../../domain/docs/markdown.ts';

interface Props {
  kb: LocalKb;
  docs: readonly LocalDoc[];
  onNavigate: (hash: string) => void;
}

export function KbToc({ kb, docs, onNavigate }: Props) {
  const rows = useMemo(() => tocRows(docs, kb.id), [docs, kb.id]);
  return (
    <div className="docs-kb-toc">
      <header className="docs-kb-toc-head">
        <h1 className="docs-kb-toc-title">{DOCS_COPY.docsTocTitle}</h1>
        <p className="docs-kb-toc-summary">{DOCS_COPY.docsTocSummary(rows.length)}</p>
      </header>
      {rows.length === 0 ? (
        <div className="docs-empty">
          <div className="docs-empty-title">{DOCS_COPY.docsTocEmpty}</div>
        </div>
      ) : (
        <ol className="docs-kb-toc-list">
          {rows.map(({ doc, indent }) => {
            const title = doc.title.trim().length > 0 ? doc.title : DOCS_COPY.docsUnnamed;
            return (
              <li key={doc.id} className="docs-kb-toc-row" style={{ paddingLeft: `${indent * 20}px` }}>
                <a
                  href={docsDocHash(kb.id, doc.id)}
                  className="docs-kb-toc-link"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(docsDocHash(kb.id, doc.id));
                  }}
                >
                  <span className="docs-kb-toc-name">
                    {doc.pinned ? <span aria-hidden="true">📌 </span> : null}
                    {title}
                  </span>
                  <span className="docs-kb-toc-dots" aria-hidden="true" />
                  <span className="docs-kb-toc-time">{formatDocTime(doc.updatedAt)}</span>
                </a>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}