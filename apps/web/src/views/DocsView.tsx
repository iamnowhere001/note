/** 文档路由壳（M67-01 / M68-01 / M95-04）：docs.css 改为随分块加载的样式资产；总览与知识库页各自按需加载（可预取）。 */
import { Suspense } from 'react';
import '../styles/docs.css';
import { COPY } from '../design/copy.ts';
import { DOCS_COPY } from '../design/docsCopy.ts';
import { createLazyView } from '../app/lazyView.ts';
import { useIdlePreload } from '../app/useIdlePreload.ts';
import { useDocsSnapshot } from '../hooks/useDocsStore.ts';
import { useDocsActions } from '../hooks/useDocsActions.ts';
import { DocsOverview } from '../components/docs/DocsOverview.tsx';
import type { WebNoteStore } from '../store/web-store.ts';

const kbPage = createLazyView(
  () => import('../components/docs/KbPage.tsx').then((m) => ({ default: m.KbPage })),
  'KbPage',
);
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
  createNote: (content: string) => string;
}

export function DocsView({
  store,
  version,
  kbId,
  docId,
  heading,
  docsToc = false,
  showToast,
  onNavigate,
  refresh,
  createNote,
}: Props) {
  const snap = useDocsSnapshot(store, version);
  const actions = useDocsActions(store, showToast, refresh);

  const overview = kbId === null && docId === null;
  // 停留在总览页时空闲预热知识库页分块（文档树/首页/文档页），点进知识库不再等分块（省流量模式跳过）
  useIdlePreload(kbPage, overview);

  // 卡片回链直达 `#/doc/<docId>`：不带 kbId，按 docId 反查所属知识库；找不到则给出明确缺失态
  const directDoc = kbId === null && docId !== null ? (snap.docs.find((d) => d.id === docId) ?? null) : null;
  const effectiveKbId = kbId ?? (directDoc ? directDoc.kbId : null);
  const kb = effectiveKbId === null ? null : (snap.kbs.find((k) => k.id === effectiveKbId) ?? null);
  const directGone = kbId === null && docId !== null && (directDoc === null || directDoc.deletedAt !== null);

  return (
    <div className="docs-page">
      <Suspense
        fallback={
          <p className="empty-state" role="status">
            {COPY.pageLoading}
          </p>
        }
      >
        {overview ? (
          <DocsOverview store={store} snap={snap} actions={actions} onNavigate={onNavigate} />
        ) : directGone ? (
          <div className="docs-state" role="status">
            <div className="docs-state-title">
              {directDoc ? DOCS_COPY.docsDeletedTitle : DOCS_COPY.docsMissingTitle}
            </div>
            <p>{directDoc ? DOCS_COPY.docsDeletedBody : DOCS_COPY.docsMissingBody}</p>
            <button type="button" className="btn" onClick={() => onNavigate('#/docs')}>
              {DOCS_COPY.docsBackToOverview}
            </button>
          </div>
        ) : !kb || kb.deletedAt !== null || effectiveKbId === null ? (
          <div className="docs-state" role="status">
            <div className="docs-state-title">{DOCS_COPY.docsKbMissingTitle}</div>
            <p>{DOCS_COPY.docsKbMissingBody}</p>
            <button type="button" className="btn" onClick={() => onNavigate('#/docs')}>
              {DOCS_COPY.docsBackToOverview}
            </button>
          </div>
        ) : (
          <KbPageView
            key={effectiveKbId}
            store={store}
            snap={snap}
            version={version}
            kbId={effectiveKbId}
            docId={docId}
            heading={heading}
            view={docId === null ? (docsToc ? 'toc' : 'home') : 'doc'}
            actions={actions}
            onNavigate={onNavigate}
            refresh={refresh}
            createNote={createNote}
            showToast={showToast}
          />
        )}
      </Suspense>
    </div>
  );
}
