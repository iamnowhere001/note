/** 文档阅读页（M68-01 接入左树后）：工具条（面包屑 / 置顶 / 更多菜单）、冲突提示、正文渲染与右侧大纲。 */
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LocalDoc, LocalKb, LocalNote } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash, docsKbHash } from '../../app/router.ts';
import { countChars, formatDocTime } from '../../domain/docs/markdown.ts';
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
import { IconKeyboard, IconLink, IconMove, IconTrash } from '../Icon.tsx';
import { findShortcutRow, platformFromNavigator, shortcutRowText } from '../../domain/shortcuts/catalog.ts';
import type { DocsMenuItem } from './DocsMenu.tsx';
import { DocToolbar } from './DocToolbar.tsx';
import { DocIconPicker } from './DocIconPicker.tsx';
import { DocsOutline } from './DocsOutline.tsx';
import { Markdown } from './Markdown.tsx';
import { NoteEmbed } from './NoteEmbed.tsx';
import { parseDocCached } from './parse.ts';
import { useDocPagePosition } from './useDocPagePosition.ts';
import type { EditorRefLinks } from './editor/refLinks.ts';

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

function DocPageInner({ store, kb, kbs, doc, docs, notes, heading, actions, onNavigate, onOpenMove, refresh, version = 0 }: Props) {
  const hp = useDocHistoryPanel(store, doc, version, refresh);
  const [outlineOpen, setOutlineOpen] = useState(() => readDocsOutlineOpen(store));
  const [editing, setEditing] = useState(false);
  const [editorMode, setEditorMode] = useState<'wysiwyg' | 'source'>('wysiwyg');
  const editorRef = useRef<import('./editor/DocEditor.tsx').DocEditorHandle>(null);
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
  const content = doc.content;
  // 编辑中 400ms 自动保存会持续更新 doc.content；此时阅读视图并未挂载，冻结为进入编辑时的快照，
  // 避免每次落库都对整篇重新做 mdast 解析（大纲在退出编辑后随正文一起刷新）
  const editBaseRef = useRef(content);
  const parseInput = editing ? editBaseRef.current : content;
  const parsed = useMemo(() => parseDocCached(doc.id, parseInput), [doc.id, parseInput]);
  const startEdit = useCallback(() => {
    editBaseRef.current = content;
    setEditing(true);
  }, [content]);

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
  const resolveDocTitle = useCallback(
    (id: string): string | null => {
      const target = docs.find((d) => d.id === id && d.deletedAt === null);
      if (!target) return null;
      const trimmed = target.title.trim();
      return trimmed.length > 0 ? trimmed : DOCS_COPY.docsUnnamed;
    },
    [docs],
  );
  const openDocLink = useCallback(
    (id: string, slug: string | null) => {
      const href = docHref(id, slug);
      if (href) onNavigate(href);
    },
    [docHref, onNavigate],
  );
  const refLinks = useMemo<EditorRefLinks>(
    () => ({ notes, docs, noteById, resolveDocHref: docHref, resolveDocTitle, onOpenNote: openNote, onOpenDoc: openDocLink }),
    [notes, docs, noteById, docHref, resolveDocTitle, openNote, openDocLink],
  );

  useDocPagePosition({ store, kb, doc, heading, parsed });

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
        startEdit();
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
  }, [editing, focusMode, toggleFocus, exitFocus, hp, startEdit]);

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
  const original = doc.conflictOf ? docs.find((d) => d.id === doc.conflictOf) : null;
  const docHrefForSlug = useCallback((slug: string) => docsDocHash(kb.id, doc.id, slug), [kb.id, doc.id]);

  // 文档「更多」菜单展示的当前平台键帽（速查目录单一事实来源；Windows 的专注 / 打字机键位与 mac 不同）
  const shortcutPlatform = platformFromNavigator(typeof navigator === 'undefined' ? '' : navigator.platform || navigator.userAgent || '');
  const shortcutHint = (rowId: string): string | undefined => {
    const row = findShortcutRow(rowId);
    return row ? shortcutRowText(row, shortcutPlatform) : undefined;
  };
  const moveItems: DocsMenuItem[] = [
    {
      key: 'focus',
      meta: shortcutHint('docs-focus'),
      label: DOCS_COPY.docsFocusMode,
      radio: true,
      checked: focusMode,
      onSelect: toggleFocus,
    },
    {
      key: 'typewriter',
      meta: shortcutHint('docs-typewriter'),
      label: DOCS_COPY.docsTypewriter,
      radio: true,
      checked: typewriter,
      onSelect: toggleTypewriter,
    },
    {
      key: 'shortcuts',
      label: DOCS_COPY.docsShortcuts,
      icon: <IconKeyboard size={15} />,
      onSelect: () => onNavigate('#/settings/shortcuts'),
    },
    {
      key: 'copy',
      label: DOCS_COPY.docsTreeCopyLink,
      icon: <IconLink size={15} />,
      onSelect: () => void actions.copyDocLink(kb.id, doc.id),
    },
    { key: 'move', label: DOCS_COPY.docsTreeMove, icon: <IconMove size={15} />, onSelect: () => onOpenMove(doc) },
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
          <DocToolbar
            kb={kb}
            doc={doc}
            ancestors={ancestors}
            historyOpen={hp.open}
            editing={editing}
            editorMode={editorMode}
            moveItems={moveItems}
            onNavigate={onNavigate}
            onTogglePin={() => actions.pinDoc(doc.id, !doc.pinned)}
            onOpenHistory={hp.openPanel}
            onEdit={() => {
              hp.close();
              startEdit();
            }}
            onFinishEdit={() => editorRef.current?.finish()}
            onSetEditorMode={(next) => editorRef.current?.setMode(next)}
            onEditorFind={() => editorRef.current?.openFind(false)}
          />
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

          <div className="docs-layout">
            <div className="docs-col">
              {editing ? (
                <Suspense
                  fallback={
                    <p className="docs-editor-loading" role="status">
                      {DOCS_COPY.docsEditorLoading}
                    </p>
                  }
                >
                  <DocEditor
                    ref={editorRef}
                    store={store}
                    doc={doc}
                    refLinks={refLinks}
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
                    onModeChange={setEditorMode}
                  />
                </Suspense>
              ) : hp.selectedEntry ? (
                <DocHistoryDiff entry={hp.selectedEntry} doc={doc} />
              ) : (
                <>
                  <header className="docs-head">
                    <DocIconPicker icon={doc.icon} onChange={(next) => actions.setDocIcon(doc.id, next)} />
                    <h1 className={title.length === 0 ? 'docs-title is-unnamed' : 'docs-title'}>{displayTitle}</h1>
                  </header>
                  <article className="docs-paper" aria-label={displayTitle}>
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
                </>
              )}
            </div>
            <DocsOutline
              toc={parsed.toc}
              open={outlineOpen}
              onToggle={toggleOutline}
              docHrefForSlug={docHrefForSlug}
            />
          </div>
        </main>
      {hp.open ? (
        <DocHistoryDrawer entries={hp.entries} loading={hp.loading} selectedId={hp.selectedId} onSelect={hp.select} onRename={hp.rename} onDelete={hp.remove} onClose={hp.close} />
      ) : null}
      {hp.selectedEntry ? <DocHistoryActions entry={hp.selectedEntry} onRestore={hp.restore} onBack={() => hp.select(null)} /> : null}
      </div>
    </>
  );
}

export const DocPage = memo(DocPageInner);
