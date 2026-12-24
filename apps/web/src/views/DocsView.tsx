/** 文档路由壳（M67-01 / M68-01）：注入 docs.css，按路由分发总览 / 知识库页（首页/目录/文档）与知识库缺失态。 */
import { useLayoutEffect } from 'react';
import docsCss from '../styles/docs.css?inline';
import { DOCS_COPY } from '../design/docsCopy.ts';
import { useDocsSnapshot } from '../hooks/useDocsStore.ts';
import { useDocsActions } from '../hooks/useDocsActions.ts';
import { DocsOverview } from '../components/docs/DocsOverview.tsx';
import { KbPage } from '../components/docs/KbPage.tsx';
import type { WebNoteStore } from '../store/web-store.ts';

interface Props {
  store: WebNoteStore;
  version: number;
  kbId: string | null;
  docId: string | null;
  heading: string | null;
  docsToc?: boolean;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  onNavigate: (hash: string) => void;
  refresh?: () => void;
}

export function DocsView({ store, version, kbId, docId, heading, docsToc = false, showToast, onNavigate, refresh }: Props) {
  useLayoutEffect(() => {
    const style = document.createElement('style');
    style.dataset.docsCss = '';
    style.textContent = docsCss;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const snap = useDocsSnapshot(store, version);
  const actions = useDocsActions(store, showToast, refresh);

  if (kbId === null) {
    return (
      <div className="docs-page">
        <DocsOverview store={store} snap={snap} actions={actions} onNavigate={onNavigate} />
      </div>
    );
  }

  const kb = snap.kbs.find((k) => k.id === kbId) ?? null;
  if (!kb || kb.deletedAt !== null) {
    return (
      <div className="docs-page">
        <div className="docs-state" role="status">
          <div className="docs-state-title">{DOCS_COPY.docsKbMissingTitle}</div>
          <p>{DOCS_COPY.docsKbMissingBody}</p>
          <button type="button" className="btn" onClick={() => onNavigate('#/docs')}>
            {DOCS_COPY.docsBackToOverview}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="docs-page">
      <KbPage
        key={kbId}
        store={store}
        snap={snap}
        version={version}
        kbId={kbId}
        docId={docId}
        heading={heading}
        view={docId === null ? (docsToc ? 'toc' : 'home') : 'doc'}
        actions={actions}
        onNavigate={onNavigate}
        refresh={refresh}
      />
    </div>
  );
}
