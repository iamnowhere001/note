/** 文档阅读壳（M67-01/02）：直链阅读、卡片引用/嵌入、内链解析、标题锚点与右侧大纲；总览/知识库页/树/侧栏入口在 M68-01。 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import docsCss from '../styles/docs.css?inline';
import { DOCS_COPY } from '../design/docsCopy.ts';
import { countChars, formatDocTime } from '../domain/docs/markdown.ts';
import { pickHeadingTarget } from '../domain/docs/outline.ts';
import { readDocsOutlineOpen, writeDocsOutlineOpen } from '../domain/docs/prefs.ts';
import { parseDoc } from '../components/docs/parse.ts';
import { Markdown } from '../components/docs/Markdown.tsx';
import { NoteEmbed } from '../components/docs/NoteEmbed.tsx';
import { DocsOutline } from '../components/docs/DocsOutline.tsx';
import { useDocsSnapshot } from '../hooks/useDocsStore.ts';
import { useNotesSnapshot } from '../hooks/useNotesSnapshot.ts';
import type { WebNoteStore } from '../store/web-store.ts';

interface Props {
  store: WebNoteStore;
  version: number;
  kbId: string | null;
  docId: string | null;
  heading: string | null;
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

export function DocsView({ store, version, kbId, docId, heading, onNavigate }: Props) {
  useLayoutEffect(() => {
    const style = document.createElement('style');
    style.dataset.docsCss = '';
    style.textContent = docsCss;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const snap = useDocsSnapshot(store, version);
  const notes = useNotesSnapshot(store, version);
  const [outlineOpen, setOutlineOpen] = useState(() => readDocsOutlineOpen(store));
  const anchorTimer = useRef<number | null>(null);

  const kb = kbId === null ? null : (snap.kbs.find((k) => k.id === kbId) ?? null);
  const doc = docId === null ? null : (snap.docs.find((d) => d.id === docId) ?? null);
  const content = doc?.content ?? '';
  const parsed = useMemo(() => (doc ? parseDoc(content) : null), [doc, content]);

  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const docHref = useCallback(
    (id: string, slug: string | null): string | null => {
      const target = snap.docs.find((d) => d.id === id);
      if (!target || target.deletedAt !== null) return null;
      const targetKb = snap.kbs.find((k) => k.id === target.kbId);
      if (!targetKb || targetKb.deletedAt !== null) return null;
      const base = `#/docs/${encodeURIComponent(targetKb.id)}/${encodeURIComponent(target.id)}`;
      return slug ? `${base}/${encodeURIComponent(slug)}` : base;
    },
    [snap],
  );
  const noteRefState = useCallback(
    (id: string): 'ok' | 'missing' => {
      const note = noteById.get(id);
      return note && note.deletedAt === null ? 'ok' : 'missing';
    },
    [noteById],
  );
  const openNote = useCallback((id: string) => onNavigate(`#/note/${encodeURIComponent(id)}`), [onNavigate]);
  const renderNoteEmbed = useCallback(
    (id: string, label: string) => (
      <NoteEmbed noteId={id} label={label} note={noteById.get(id) ?? null} onOpenNote={openNote} />
    ),
    [noteById, openNote],
  );

  // 切换文档：回到顶部
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [kbId, docId]);

  // 标题锚点：滚动到目标标题、聚焦并临时高亮；未知 slug 留顶部
  useEffect(() => {
    if (!parsed || !heading) return;
    const targetId = pickHeadingTarget(parsed.toc, heading);
    if (!targetId) return;
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      if (cancelled) return;
      const el = document.getElementById(targetId);
      if (!el) return;
      const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
      el.classList.add('is-anchor-target');
      if (anchorTimer.current !== null) window.clearTimeout(anchorTimer.current);
      anchorTimer.current = window.setTimeout(() => el.classList.remove('is-anchor-target'), 1600);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      if (anchorTimer.current !== null) {
        window.clearTimeout(anchorTimer.current);
        anchorTimer.current = null;
      }
    };
  }, [parsed, heading, docId]);

  const toggleOutline = useCallback(() => {
    setOutlineOpen((prev) => {
      const next = !prev;
      writeDocsOutlineOpen(store, next);
      return next;
    });
  }, [store]);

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
  const docHrefForSlug = (slug: string): string =>
    `#/docs/${encodeURIComponent(kb.id)}/${encodeURIComponent(doc.id)}/${encodeURIComponent(slug)}`;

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
          <Markdown
            content={doc.content}
            parsed={parsed ?? undefined}
            onOpenNote={openNote}
            resolveDocHref={docHref}
            noteRefState={noteRefState}
            renderNoteEmbed={renderNoteEmbed}
          />
        </article>
      </main>
      <DocsOutline toc={parsed?.toc ?? []} open={outlineOpen} onToggle={toggleOutline} docHrefForSlug={docHrefForSlug} />
    </div>
  );
}