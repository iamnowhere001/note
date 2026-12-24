/** 文档阅读页（M68-01 接入左树后）：工具条（面包屑 / 置顶 / 更多菜单）、冲突提示、正文渲染与右侧大纲。 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LocalDoc, LocalKb, LocalNote } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash, docsKbHash } from '../../app/router.ts';
import { countChars, formatDocTime } from '../../domain/docs/markdown.ts';
import { pickHeadingTarget } from '../../domain/docs/outline.ts';
import { readDocsOutlineOpen, readDocsParagraphFocus, readDocsTypewriter, writeDocsOutlineOpen, writeDocsParagraphFocus, writeDocsTypewriter } from '../../domain/docs/prefs.ts';
import { useDocFocusMode } from './useDocFocusMode.ts';
import { DocHistoryActions } from './DocHistoryActions.tsx';
import { DocHistoryDrawer } from './DocHistoryDrawer.tsx';
import { DocHistoryDiff } from './DocHistoryDiff.tsx';
import { useDocHistoryPanel } from './useDocHistoryPanel.ts';
import { resolveDocsKey } from '../../domain/docs/keys.ts';
import { ancestorsOf } from '../../domain/docs/tree.ts';
import type { DocsActions } from '../../hooks/useDocsActions.ts';
import type { WebNoteStore } from '../../store/web-store.ts';
import { IconEdit, IconLink, IconMove, IconPin, IconTrash } from '../Icon.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';
import { DocsOutline } from './DocsOutline.tsx';
import { Markdown } from './Markdown.tsx';
import { NoteEmbed } from './NoteEmbed.tsx';
import { parseDoc } from './parse.ts';

interface Props {
  store: WebNoteStore;
  kb: LocalKb;
  kbs: readonly LocalKb[];
  doc: LocalDoc;
  docs: readonly LocalDoc[];
  notes: readonly LocalNote[];
  heading: string | null;
  actions: DocsActions;
  onNavigate: (hash: string) => void;
  onOpenMove: (doc: LocalDoc) => void;
  refresh?: () => void;
  version?: number;
}

const DocEditor = lazy(() => import('./editor/DocEditor.tsx').then((m) => ({ default: m.DocEditor })));

export function DocPage({ store, kb, kbs, doc, docs, notes, heading, actions, onNavigate, onOpenMove, refresh, version = 0 }: Props) {
  const hp = useDocHistoryPanel(store, doc, version, refresh);
  const [outlineOpen, setOutlineOpen] = useState(() => readDocsOutlineOpen(store));
  const [editing, setEditing] = useState(false);
  const { focusMode, toggleFocus, exitFocus } = useDocFocusMode();
  const [exitVisible, setExitVisible] = useState(false);
  const stripTimer = useRef<number | null>(null);
  const [typewriter, setTypewriter] = useState(() => readDocsTypewriter(store));
  const [paragraphFocus, setParagraphFocus] = useState(() => readDocsParagraphFocus(store));
  const toggleTypewriter = useCallback(() => {
    setTypewriter((prev) => {
      const next = !prev;
      writeDocsTypewriter(store, next);
      return next;
    });
  }, [store]);
  const toggleParagraphFocus = useCallback(() => {
    setParagraphFocus((prev) => {
      const next = !prev;
      writeDocsParagraphFocus(store, next);
      return next;
    });
  }, [store]);
  useEffect(
    () => () => {
      if (stripTimer.current !== null) window.clearTimeout(stripTimer.current);
    },
    [],
  );
  const onStripEnter = () => {
    if (stripTimer.current !== null) window.clearTimeout(stripTimer.current);
    stripTimer.current = window.setTimeout(() => setExitVisible(true), 400);
  };
  const onStripLeave = () => {
    if (stripTimer.current !== null) window.clearTimeout(stripTimer.current);
    setExitVisible(false);
  };
  const anchorTimer = useRef<number | null>(null);
  const content = doc.content;
  const parsed = useMemo(() => parseDoc(content), [content]);

  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const docHref = useCallback(
    (id: string, slug: string | null): string | null => {
      const target = docs.find((d) => d.id === id);
      if (!target || target.deletedAt !== null) return null;
      const targetKb = kbs.find((k) => k.id === target.kbId);
      if (!targetKb || targetKb.deletedAt !== null) return null;
      return docsDocHash(targetKb.id, target.id, slug);
    },
    [docs, kbs],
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

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [doc.id]);

  useEffect(() => {
    if (!heading) return;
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
  }, [parsed, heading, doc.id]);

  useEffect(() => {
    if (editing) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const intent = resolveDocsKey(
        {
          key: e.key,
          metaKey: e.metaKey,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          composing: e.isComposing || e.keyCode === 229,
        },
        { reading: true, editing: false, overlayOpen: hp.open },
      );
      if (intent === 'escape' && hp.open) {
        e.preventDefault();
        if (hp.selectedId !== null) hp.select(null);
        else hp.close();
        return;
      }
      if (intent === 'edit') {
        e.preventDefault();
        setEditing(true);
      } else if (intent === 'focus-mode') {
        e.preventDefault();
        toggleFocus();
      } else if (intent === 'escape' && focusMode) {
        e.preventDefault();
        exitFocus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, focusMode, toggleFocus, exitFocus, hp]);

  const toggleOutline = useCallback(() => {
    setOutlineOpen((prev) => {
      const next = !prev;
      writeDocsOutlineOpen(store, next);
      return next;
    });
  }, [store]);

  const title = doc.title.trim();
  const displayTitle = title.length > 0 ? title : DOCS_COPY.docsUnnamed;
  const words = countChars(title) + countChars(parsed.plainText);
  const ancestors = useMemo(() => ancestorsOf(docs, doc.id), [docs, doc.id]);
  const crumbs = ancestors.length > 2 ? [ancestors[0]!, ancestors[ancestors.length - 1]!] : ancestors;
  const original = doc.conflictOf ? docs.find((d) => d.id === doc.conflictOf) : null;

  const moveItems: DocsMenuItem[] = [
    {
      key: 'focus',
      label: DOCS_COPY.docsFocusMode,
      radio: true,
      checked: focusMode,
      onSelect: toggleFocus,
    },
    {
      key: 'typewriter',
      label: DOCS_COPY.docsTypewriter,
      radio: true,
      checked: typewriter,
      onSelect: toggleTypewriter,
    },
    {
      key: 'copy',
      label: DOCS_COPY.docsTreeCopyLink,
      icon: <IconLink size={15} />,
      onSelect: () => void actions.copyDocLink(kb.id, doc.id),
    },
    { key: 'move', label: DOCS_COPY.docsTreeMove, icon: <IconMove size={15} />, onSelect: () => onOpenMove(doc) },
    {
      key: 'history',
      label: DOCS_COPY.docsHistoryTitle,
      onSelect: hp.openPanel,
    },
    {
      key: 'delete',
      label: DOCS_COPY.docsDelete,
      icon: <IconTrash size={15} />,
      danger: true,
      onSelect: () => {
        actions.deleteDoc(doc.id);
        onNavigate(docsKbHash(kb.id));
      },
    },
  ];

  return (
    <>
      {focusMode ? (
        <div
          className="docs-focus-strip"
          data-tauri-drag-region
          aria-label={DOCS_COPY.docsFocusStripLabel}
          onMouseEnter={onStripEnter}
          onMouseLeave={onStripLeave}
        >
          {exitVisible ? (
            <button type="button" className="docs-focus-exit" onClick={exitFocus}>
              {DOCS_COPY.docsExitFocus}
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="docs-shell" data-focus-mode={focusMode ? 'true' : undefined}>
      <main className="docs-main">
        <div className="docs-toolbar">
          <nav className="docs-toolbar-crumb" aria-label={DOCS_COPY.docsBreadcrumbLabel}>
            <a
              href={docsKbHash(kb.id)}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(docsKbHash(kb.id));
              }}
            >
              {kb.title}
            </a>
            {crumbs.map((c, i) => (
              <span key={c.id} className="docs-crumb-seg">
                <span className="docs-crumb-sep" aria-hidden="true">
                  /
                </span>
                {ancestors.length > 2 && i === 0 ? (
                  <span className="docs-crumb-ellipsis" title={ancestors.map((a) => a.title).join(' / ')}>
                    …/
                  </span>
                ) : null}
                <a
                  href={docsDocHash(kb.id, c.id)}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(docsDocHash(kb.id, c.id));
                  }}
                >
                  {c.title.trim().length > 0 ? c.title : DOCS_COPY.docsUnnamed}
                </a>
              </span>
            ))}
            <span className="docs-crumb-sep" aria-hidden="true">
              /
            </span>
            <span className="docs-crumb-current" aria-current="page">
              {displayTitle}
            </span>
          </nav>
          <div className="docs-toolbar-actions">
            <button
              type="button"
              className={`docs-icon-btn${doc.pinned ? ' is-active' : ''}`}
              aria-label={doc.pinned ? DOCS_COPY.docsUnpinDoc : DOCS_COPY.docsPinDoc}
              aria-pressed={doc.pinned}
              title={doc.pinned ? DOCS_COPY.docsUnpinDoc : DOCS_COPY.docsPinDoc}
              onClick={() => actions.pinDoc(doc.id, !doc.pinned)}
            >
              <IconPin size={16} />
            </button>
            <button
              type="button"
              className="docs-icon-btn"
              aria-label={DOCS_COPY.docsEdit}
              title={DOCS_COPY.docsEdit}
              onClick={() => {
                hp.close();
                setEditing(true);
              }}
            >
              <IconEdit size={16} />
            </button>
            <DocsMenu
              items={moveItems}
              label={DOCS_COPY.docsMoreMenu}
              menuLabel={DOCS_COPY.docsMoreMenu}
            />
          </div>
        </div>

        {doc.conflictOf !== null ? (
          <div className="docs-conflict-notice" role="status">
            <span>{DOCS_COPY.docsConflictNotice}</span>
            {original && original.deletedAt === null ? (
              <a
                href={docsDocHash(kb.id, original.id)}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(docsDocHash(kb.id, original.id));
                }}
              >
                {DOCS_COPY.docsConflictViewOriginal}
              </a>
            ) : null}
          </div>
        ) : null}

        {editing ? (
          <Suspense
            fallback={
              <p className="docs-editor-loading" role="status">
                {DOCS_COPY.docsEditorLoading}
              </p>
            }
          >
            <DocEditor
              store={store}
              doc={doc}
              onExit={() => {
                setEditing(false);
                refresh?.();
              }}
              onRefresh={refresh}
              focusMode={focusMode}
              onToggleFocus={toggleFocus}
              typewriter={typewriter}
              paragraphFocus={paragraphFocus}
              onToggleTypewriter={toggleTypewriter}
              onToggleParagraphFocus={toggleParagraphFocus}
            />
          </Suspense>
        ) : hp.selectedEntry ? (
          <DocHistoryDiff entry={hp.selectedEntry} doc={doc} />
        ) : (
          <article className="docs-paper" aria-label={displayTitle}>
            <h1 className={title.length > 0 ? 'docs-title' : 'docs-title is-unnamed'}>{displayTitle}</h1>
            <div className="docs-meta">
              <span>{DOCS_COPY.docsWordCount(words)}</span>
              <span className="docs-meta-sep" aria-hidden="true">
                ·
              </span>
              <span>{DOCS_COPY.docsUpdatedAt(formatDocTime(doc.updatedAt))}</span>
            </div>
            <Markdown
              content={doc.content}
              parsed={parsed}
              onOpenNote={openNote}
              resolveDocHref={docHref}
              noteRefState={noteRefState}
              renderNoteEmbed={renderNoteEmbed}
            />
          </article>
        )}
      </main>
      <DocsOutline
        toc={parsed.toc}
        open={outlineOpen}
        onToggle={toggleOutline}
        docHrefForSlug={(slug) => docsDocHash(kb.id, doc.id, slug)}
      />
      {hp.open ? (
        <DocHistoryDrawer entries={hp.entries} loading={hp.loading} selectedId={hp.selectedId} onSelect={hp.select} onRename={hp.rename} onDelete={hp.remove} onClose={hp.close} />
      ) : null}
      {hp.selectedEntry ? <DocHistoryActions entry={hp.selectedEntry} onRestore={hp.restore} onBack={() => hp.select(null)} /> : null}
      </div>
    </>
  );
}