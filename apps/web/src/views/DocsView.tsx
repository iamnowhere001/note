/** 文档路由壳（M67-01 / M68-01 / M95-04）：docs.css 改为随分块加载的样式资产；总览与知识库页各自按需加载（可预取）。 */
import { Suspense } from 'react';
import '../styles/docs.css';
import { COPY } from '../design/copy.ts';
import { DOCS_COPY } from '../design/docsCopy.ts';
import { createLazyView } from '../app/lazyView.ts';
import { useIdlePreload } from '../app/useIdlePreload.ts';
import { useDocsSnapshot } from '../hooks/useDocsStore.ts';
import { useDocsActions } from '../hooks/useDocsActions.ts';
import type { WebNoteStore } from '../store/web-store.ts';

const overview = createLazyView(() => import('../components/docs/DocsOverview.tsx').then((m) => ({ default: m.DocsOverview })), 'DocsOverview');
const kbPage = createLazyView(() => import('../components/docs/KbPage.tsx').then((m) => ({ default: m.KbPage })), 'KbPage');
const DocsOverviewView = overview.View;
const KbPageView = kbPage.View;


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
  const snap = useDocsSnapshot(store, version);
  const actions = useDocsActions(store, showToast, refresh);

  // 停留在总览页时空闲预热知识库页分块（文档树/首页/文档页），点进知识库不再等分块（省流量模式跳过）
  useIdlePreload(kbPage, kbId === null);

  const kb = kbId === null ? null : (snap.kbs.find((k) => k.id === kbId) ?? null);

  return (
    <div className="docs-page">
      <Suspense fallback={<p className="empty-state" role="status">{COPY.pageLoading}</p>}>
        {kbId === null ? (
          <DocsOverviewView store={store} snap={snap} actions={actions} onNavigate={onNavigate} />
        ) : !kb || kb.deletedAt !== null ? (
          <div className="docs-state" role="status">
            <div className="docs-state-title">{DOCS_COPY.docsKbMissingTitle}</div>
            <p>{DOCS_COPY.docsKbMissingBody}</p>
            <button type="button" className="btn" onClick={() => onNavigate('#/docs')}>
              {DOCS_COPY.docsBackToOverview}
            </button>
          </div>
        ) : (
          <KbPageView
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
        )}
      </Suspense>
    </div>
  );
}
