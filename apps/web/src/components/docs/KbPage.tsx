/** 知识库页壳（M68-01 / M95-04）：左栏文档树 + 主区（首页/目录/文档）+ 窄屏抽屉 + 移动到…对话框；文档页（含 Markdown 管线）按需加载。 */
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import { createLazyView } from '../../app/lazyView.ts';
import { useIdlePreload } from '../../app/useIdlePreload.ts';
import type { LocalDoc } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsKbHash } from '../../app/router.ts';
import type { DocsSnapshot } from '../../hooks/useDocsStore.ts';
import { useDocsTree } from '../../hooks/useDocsTree.ts';
import { useNotesSnapshot } from '../../hooks/useNotesSnapshot.ts';
import type { DocsActions } from '../../hooks/useDocsActions.ts';
import type { WebNoteStore } from '../../store/web-store.ts';
import { IconMenu } from '../icons/Icon.tsx';
import { DocMoveDialog } from './DocMoveDialog.tsx';
import { DocsRail } from './DocsRail.tsx';
import { KbHome } from './KbHome.tsx';
import { KbToc } from './KbToc.tsx';

const docPage = createLazyView(() => import('./DocPage.tsx').then((m) => ({ default: m.DocPage })), 'DocPage');
const DocPageView = docPage.View;

interface Props {
  store: WebNoteStore;
  snap: DocsSnapshot;
  version: number;
  kbId: string;
  docId: string | null;
  heading: string | null;
  view: 'home' | 'toc' | 'doc';
  actions: DocsActions;
  onNavigate: (hash: string) => void;
  refresh?: () => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  createNote: (content: string) => string;
}

export function KbPage({ store, snap, version, kbId, docId, heading, view, actions, onNavigate, refresh, showToast, createNote }: Props) {
  const notes = useNotesSnapshot(store, version);
  const treeState = useDocsTree(store, kbId);
  const [moveDoc, setMoveDoc] = useState<LocalDoc | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerBtnRef = useRef<HTMLButtonElement>(null);

  const kb = snap.kbs.find((k) => k.id === kbId) ?? null;

  useEffect(() => {
    setDrawerOpen(false);
  }, [docId, view, kbId]);

  // 切到首页/目录时回到顶部；文档页的阅读位置由 DocPage 自己恢复或回顶
  useEffect(() => {
    if (view !== 'doc') window.scrollTo({ top: 0 });
  }, [kbId, view, docId]);

  // 停留在首页/目录时空闲预热文档页分块（含 Markdown 渲染管线），点开文档不再等分块（省流量模式跳过）
  useIdlePreload(docPage, view !== 'doc');

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        setDrawerOpen(false);
        window.requestAnimationFrame(() => drawerBtnRef.current?.focus({ preventScroll: true }));
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    window.requestAnimationFrame(() => drawerBtnRef.current?.focus({ preventScroll: true }));
  }, []);

  if (!kb || kb.deletedAt !== null) return null;

  const doc = docId === null ? null : (snap.docs.find((d) => d.id === docId) ?? null);
  let main = null;
  if (view === 'doc') {
    if (doc && doc.deletedAt === null) {
      main = (
        <Suspense fallback={<p className="empty-state" role="status">{COPY.pageLoading}</p>}>
          <DocPageView
            key={`${kb.id}:${doc.id}`}
            store={store}
            kb={kb}
            kbs={snap.kbs}
            doc={doc}
            docs={snap.docs}
            notes={notes}
            heading={heading}
            actions={actions}
            onNavigate={onNavigate}
            onOpenMove={setMoveDoc}
            refresh={refresh}
            version={version}
            showToast={showToast}
            createNote={createNote}
          />
        </Suspense>
      );
    } else {
      const deleted = doc !== null && doc.deletedAt !== null;
      main = (
        <div className="docs-state" role="status">
          <div className="docs-state-title">{deleted ? DOCS_COPY.docsDeletedTitle : DOCS_COPY.docsMissingTitle}</div>
          <p>{deleted ? DOCS_COPY.docsDeletedBody : DOCS_COPY.docsMissingBody}</p>
          <div className="docs-state-actions">
            {deleted && (
              <button type="button" className="btn btn-line" onClick={() => onNavigate('#/settings/trash')}>
                {DOCS_COPY.docsGoTrash}
              </button>
            )}
            <button type="button" className="btn" onClick={() => onNavigate(docsKbHash(kb.id))}>
              {DOCS_COPY.docsBackHome}
            </button>
          </div>
        </div>
      );
    }
  } else if (view === 'toc') {
    main = <KbToc key={kb.id} kb={kb} docs={snap.docs} onNavigate={onNavigate} />;
  } else {
    main = <KbHome key={kb.id} store={store} kb={kb} docs={snap.docs} actions={actions} onNavigate={onNavigate} />;
  }

  const allDocs = snap.docs;

  return (
    <div className={`docs-kb-page${drawerOpen ? ' is-drawer-open' : ''}`}>
      <aside className="docs-rail" id="docs-rail" aria-label={DOCS_COPY.docsRailLabel}>
        <DocsRail
          key={kb.id}
          kbs={snap.kbs}
          docs={allDocs}
          kb={kb}
          view={view}
          currentDocId={docId}
          treeState={treeState}
          actions={actions}
          onNavigate={onNavigate}
          onOpenMove={setMoveDoc}
        />
      </aside>
      {drawerOpen ? <div className="docs-rail-scrim" onClick={closeDrawer} aria-hidden="true" /> : null}
      <div className="docs-kb-main">
        <button
          ref={drawerBtnRef}
          type="button"
          className="docs-icon-btn docs-drawer-btn"
          aria-label={DOCS_COPY.docsOpenTree}
          aria-controls="docs-rail"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
        >
          <IconMenu size={18} />
        </button>
        {main}
      </div>
      {moveDoc ? (
        <DocMoveDialog
          store={store}
          doc={moveDoc}
          kbs={snap.kbs}
          docs={snap.docs}
          actions={actions}
          onClose={() => setMoveDoc(null)}
        />
      ) : null}
    </div>
  );
}