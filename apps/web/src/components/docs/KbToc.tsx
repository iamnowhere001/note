/** 知识库目录页（M68-01 / P0-2）：平铺全展开清单（无折叠、无「最近编辑」），与首页共用行组件。 */
import { memo, useMemo } from 'react';
import type { LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { tocRows } from '../../domain/docs/kbView.ts';
import { KbDirList } from './KbDirList.tsx';

interface Props {
  kb: LocalKb;
  docs: readonly LocalDoc[];
  onNavigate: (hash: string) => void;
}

function KbTocInner({ kb, docs, onNavigate }: Props) {
  const rows = useMemo(
    () => tocRows(docs, kb.id).map(({ doc, indent }) => ({ doc, indent, hasChildren: false })),
    [docs, kb.id],
  );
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
        <KbDirList kbId={kb.id} rows={rows} onNavigate={onNavigate} />
      )}
    </div>
  );
}

export const KbToc = memo(KbTocInner);
