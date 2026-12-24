/** 就地版本差异（M68-05）：只读段落级对齐，新增/删除用 --diff-add / --diff-del 派生令牌。 */
import { useMemo } from 'react';
import type { DocHistoryEntry, LocalDoc } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { formatDocTime } from '../../domain/docs/markdown.ts';
import { diffParagraphs, diffStats } from '../../domain/docs/historyDiff.ts';

interface Props {
  entry: DocHistoryEntry;
  doc: LocalDoc;
}

export function DocHistoryDiff({ entry, doc }: Props) {
  const diffs = useMemo(() => diffParagraphs(entry.content, doc.content), [entry.content, doc.content]);
  const stats = useMemo(() => diffStats(diffs), [diffs]);
  const label = entry.name ?? formatDocTime(entry.savedAt);
  const title = doc.title.trim();
  return (
    <article className="docs-paper docs-history-diff" aria-label={DOCS_COPY.docsHistoryDiffLabel}>
      <div className="docs-history-diff-bar" role="status">
        <span>{DOCS_COPY.docsHistoryDiffComparing(label)}</span>
        <span className="docs-history-delta">{DOCS_COPY.docsHistoryDelta(stats.added, stats.removed)}</span>
      </div>
      <h1 className={title.length > 0 ? 'docs-title' : 'docs-title is-unnamed'}>
        {title.length > 0 ? title : DOCS_COPY.docsUnnamed}
      </h1>
      {diffs.length === 0 ? (
        <p className="docs-history-diff-empty">{DOCS_COPY.docsHistoryNoDifference}</p>
      ) : (
        <div className="docs-history-diff-body">
          {diffs.map((para, i) => (
            <div key={i} className={`docs-diff-block is-${para.status}`}>
              {para.rows.map((row, j) => (
                <div key={j} className={`docs-diff-row is-${row.type}`} data-diff-row={row.type}>
                  <span className="docs-diff-mark" aria-hidden="true">
                    {row.type === 'add' ? '+' : row.type === 'del' ? '−' : ' '}
                  </span>
                  <span className="docs-diff-text">{row.text.length > 0 ? row.text : '\u00a0'}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
