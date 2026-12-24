/** 文档阅读壳（M67-01）：仅直链 `#/docs/<kbId>/<docId>` 阅读渲染与缺失态；总览/知识库页/树/侧栏入口在 M68-01。 */
import { useEffect, useLayoutEffect, useMemo } from 'react';
import docsCss from '../styles/docs.css?inline';
import { DOCS_COPY } from '../design/docsCopy.ts';
import { countChars, formatDocTime } from '../domain/docs/markdown.ts';
import { parseDoc } from '../components/docs/parse.ts';
import { Markdown } from '../components/docs/Markdown.tsx';
import { useDocsSnapshot } from '../hooks/useDocsStore.ts';
import type { WebNoteStore } from '../store/web-store.ts';

interface Props {
  store: WebNoteStore;
  version: number;
  kbId: string | null;
  docId: string | null;
  onNavigate: (hash: string) => void;
}

function StateView({ title, body, onHome }: { title: string; body: string; onHome: () => void }) {
  return (
    <div className="docs-state" role="status">
      <div className="docs-state-title">{title}</div>
      <p>{body}</p>
      <button type="button" className="btn" onClick={onHome}>
        {DOCS_COPY.docsBackHome}
      </button>
    </div>
  );
}

export function DocsView({ store, version, kbId, docId, onNavigate }: Props) {
  useLayoutEffect(() => {
    const style = document.createElement('style');
    style.dataset.docsCss = '';
    style.textContent = docsCss;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const snap = useDocsSnapshot(store, version);
  const kb = kbId === null ? null : (snap.kbs.find((k) => k.id === kbId) ?? null);
  const doc = docId === null ? null : (snap.docs.find((d) => d.id === docId) ?? null);
  const content = doc?.content ?? '';
  const parsed = useMemo(() => (doc ? parseDoc(content) : null), [doc, content]);

  // 滚动重置到顶部（切换文档时）
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [kbId, docId]);

  if (kbId === null || kb === null || kb.deletedAt !== null) {
    return (
      <div className="docs-shell">
        <main className="docs-main">
          <div className="docs-paper">
            <StateView
              title={DOCS_COPY.docsKbMissingTitle}
              body={DOCS_COPY.docsKbMissingBody}
              onHome={() => onNavigate('#/')}
            />
          </div>
        </main>
      </div>
    );
  }
  if (docId === null || doc === null || doc.deletedAt !== null) {
    const title = doc && doc.deletedAt !== null ? DOCS_COPY.docsDeletedTitle : DOCS_COPY.docsMissingTitle;
    const body = doc && doc.deletedAt !== null ? DOCS_COPY.docsDeletedBody : DOCS_COPY.docsMissingBody;
    return (
      <div className="docs-shell">
        <main className="docs-main">
          <div className="docs-paper">
            <StateView title={title} body={body} onHome={() => onNavigate(`#/docs/${encodeURIComponent(kb.id)}`)} />
          </div>
        </main>
      </div>
    );
  }

  const title = doc.title.trim();
  const words = countChars(title) + (parsed ? countChars(parsed.plainText) : 0);

  return (
    <div className="docs-shell">
      <main className="docs-main">
        <article className="docs-paper" aria-label={title.length > 0 ? title : DOCS_COPY.docsUnnamed}>
          <h1 className={title.length > 0 ? 'docs-title' : 'docs-title is-unnamed'}>
            {title.length > 0 ? title : DOCS_COPY.docsUnnamed}
          </h1>
          <div className="docs-meta">
            <span>{DOCS_COPY.docsWordCount(words)}</span>
            <span className="docs-meta-sep" aria-hidden="true">
              ·
            </span>
            <span>{DOCS_COPY.docsUpdatedAt(formatDocTime(doc.updatedAt))}</span>
          </div>
          <Markdown content={doc.content} parsed={parsed ?? undefined} onOpenNote={(id) => onNavigate(`#/note/${encodeURIComponent(id)}`)} />
        </article>
      </main>
    </div>
  );
}
