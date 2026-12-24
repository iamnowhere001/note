/** 文档编辑器主组件（M68-02）：标题 + 所见即所得/源码双模式 + 查找替换 + 400ms 防抖自动保存 + 快捷键作用域。 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DOC_LIMITS, uuidv7 } from '@note/core';
import type { LocalDoc } from '@note/sync';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { DocsAutoSaver } from '../../../domain/docs/autosave.ts';
import { analyzeWysiwygSupport } from '../../../domain/docs/editorSupport.ts';
import { titleHasMatch } from '../../../domain/docs/findReplace.ts';
import { resolveDocsKey } from '../../../domain/docs/keys.ts';
import { updateDoc } from '../../../domain/docs/localActions.ts';
import type { WebNoteStore } from '../../../store/web-store.ts';
import { FindBar } from './FindBar.tsx';
import { LinkDialog } from './LinkDialog.tsx';
import { SourceEditor, type SourceEditorHandle } from './SourceEditor.tsx';
import { WysiwygEditor, type WysiwygHandle } from './WysiwygEditor.tsx';

interface Props {
  store: WebNoteStore;
  doc: LocalDoc;
  onExit: () => void;
  onRefresh?: () => void;
}

type EditorMode = 'wysiwyg' | 'source';

interface Draft {
  title: string;
  content: string;
}

function sameDraft(a: Draft, b: Draft): boolean {
  return a.title === b.title && a.content === b.content;
}

export function DocEditor({ store, doc, onExit, onRefresh }: Props) {
  const initialSupport = useMemo(() => analyzeWysiwygSupport(doc.content), [doc.id]);
  const [title, setTitle] = useState(doc.title);
  const [mode, setMode] = useState<EditorMode>(initialSupport.supported ? 'wysiwyg' : 'source');
  const [fallbackHint, setFallbackHint] = useState(!initialSupport.supported);
  const titleRef = useRef(doc.title);
  const contentRef = useRef(doc.content);
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;
  const exitRef = useRef(onExit);
  exitRef.current = onExit;

  const saver = useRef<DocsAutoSaver<Draft> | null>(null);
  if (saver.current === null) {
    saver.current = new DocsAutoSaver<Draft>(
      (draft) => {
        try {
          updateDoc(store, doc.id, { title: draft.title, content: draft.content }, { newId: uuidv7 });
          refreshRef.current?.();
        } catch {
          // 超限等写入失败保持编辑态，不打断输入
        }
      },
      sameDraft,
      { title: doc.title, content: doc.content },
    );
  }

  const wyRef = useRef<WysiwygHandle>(null);
  const srcRef = useRef<SourceEditorHandle>(null);

  const [findOpen, setFindOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [total, setTotal] = useState(0);
  const [index, setIndex] = useState(-1);
  const [findMsg, setFindMsg] = useState('');
  const [linkOpen, setLinkOpen] = useState(false);
  const [slashOpen, setSlashOpen] = useState(false);
  const findOpenRef = useRef(false);
  findOpenRef.current = findOpen;
  const linkOpenRef = useRef(false);
  linkOpenRef.current = linkOpen;
  const slashRef = useRef(false);
  slashRef.current = slashOpen;

  const schedule = useCallback((nextTitle: string, nextContent: string) => {
    saver.current?.schedule({ title: nextTitle, content: nextContent });
  }, []);

  const finish = useCallback(() => {
    saver.current?.flush();
    exitRef.current();
  }, []);

  const onTitleChange = (value: string) => {
    titleRef.current = value;
    setTitle(value);
    schedule(value, contentRef.current);
  };

  const onContentChange = (markdown: string) => {
    if (markdown === contentRef.current) return;
    contentRef.current = markdown;
    schedule(titleRef.current, markdown);
  };

  const switchMode = (next: EditorMode) => {
    if (next === mode) return;
    setFindOpen(false);
    if (next === 'wysiwyg') {
      const support = analyzeWysiwygSupport(contentRef.current);
      if (!support.supported) {
        setFallbackHint(true);
        return;
      }
      setFallbackHint(false);
    }
    setMode(next);
  };

  const openFind = useCallback((withReplace: boolean) => {
    if (mode === 'source') {
      srcRef.current?.openFind();
      return;
    }
    setFindMsg('');
    setReplaceOpen(withReplace);
    setFindOpen(true);
  }, [mode]);

  const runSearch = useCallback((q: string) => {
    setFindMsg('');
    if (q.length === 0) {
      setTotal(0);
      setIndex(-1);
      return;
    }
    const res = wyRef.current?.search(q);
    setTotal(res?.total ?? 0);
    setIndex(res?.index ?? -1);
  }, []);

  const onQueryChange = (value: string) => {
    setQuery(value);
    runSearch(value);
  };

  const onNext = useCallback(() => {
    if (query.length === 0) return;
    const res = wyRef.current?.next(1);
    if (res) {
      setTotal(res.total);
      setIndex(res.index);
    }
  }, [query]);

  const onPrev = useCallback(() => {
    if (query.length === 0) return;
    const res = wyRef.current?.next(-1);
    if (res) {
      setTotal(res.total);
      setIndex(res.index);
    }
  }, [query]);

  const onReplaceOne = useCallback(() => {
    if (query.length === 0) return;
    const res = wyRef.current?.replaceCurrent(replacement);
    if (res) {
      setTotal(res.total);
      setIndex(res.index);
    }
  }, [query, replacement]);

  const onReplaceAll = useCallback(() => {
    if (query.length === 0) return;
    const n = wyRef.current?.replaceAll(replacement) ?? 0;
    setTotal(0);
    setIndex(-1);
    setFindMsg(DOCS_COPY.docsFindReplaced(n));
  }, [query, replacement]);

  // 全局键盘（捕获阶段）：编辑态拦截文档快捷键，阻止冒泡到全局搜索/新笔记
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const intent = resolveDocsKey(
        {
          key: e.key,
          metaKey: e.metaKey,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          composing: e.isComposing || e.keyCode === 229,
        },
        { reading: false, editing: true, overlayOpen: findOpenRef.current || linkOpenRef.current || slashRef.current },
      );
      if (!intent) return;
      if (intent === 'escape') {
        if (findOpenRef.current) {
          setFindOpen(false);
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (linkOpenRef.current) return;
        if (target?.closest('.docs-source-editor') && document.querySelector('.cm-search')) return;
        e.preventDefault();
        e.stopPropagation();
        finish();
        return;
      }
      if (intent === 'finish-edit') {
        e.preventDefault();
        e.stopPropagation();
        finish();
        return;
      }
      if (intent === 'find' || intent === 'replace') {
        e.preventDefault();
        e.stopPropagation();
        openFind(intent === 'replace');
        return;
      }
      if (intent === 'link') {
        e.preventDefault();
        e.stopPropagation();
        if (mode === 'wysiwyg') setLinkOpen(true);
        return;
      }
      if (intent === 'bold' || intent === 'italic' || intent === 'inline-code') {
        if (mode !== 'wysiwyg') return;
        e.preventDefault();
        e.stopPropagation();
        wyRef.current?.format(intent);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [finish, openFind, mode]);

  // 失焦/切后台/卸载立即 flush
  useEffect(() => {
    const flush = () => {
      saver.current?.flush();
    };
    const onVisible = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisible);
      flush();
    };
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (mode === 'wysiwyg') wyRef.current?.focus();
      else srcRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mode]);

  const displayTitle = title.trim().length > 0 ? title.trim() : DOCS_COPY.docsUnnamed;

  return (
    <div className="docs-editor" data-docs-editor data-mode={mode}>
      <input
        className="docs-editor-title"
        type="text"
        aria-label={DOCS_COPY.docsEditTitleLabel}
        placeholder={DOCS_COPY.docsTitlePlaceholder}
        maxLength={DOC_LIMITS.docTitle}
        value={title}
        onChange={(e) => onTitleChange(e.target.value)}
        onBlur={() => saver.current?.flush()}
      />
      <div className="docs-editor-toolbar" role="toolbar" aria-label={DOCS_COPY.docsEditorToolbarLabel}>
        <button
          type="button"
          className={`docs-tool-btn${mode === 'wysiwyg' ? ' is-active' : ''}`}
          aria-pressed={mode === 'wysiwyg'}
          onClick={() => switchMode('wysiwyg')}
        >
          {DOCS_COPY.docsWysiwygMode}
        </button>
        <button
          type="button"
          className={`docs-tool-btn${mode === 'source' ? ' is-active' : ''}`}
          aria-pressed={mode === 'source'}
          aria-label={DOCS_COPY.docsSourceMode}
          onClick={() => switchMode('source')}
        >
          {DOCS_COPY.docsSourceMode}
        </button>
        {mode === 'wysiwyg' ? (
          <>
            <span className="docs-tool-sep" aria-hidden="true" />
            <button type="button" className="docs-tool-btn" aria-label={DOCS_COPY.docsBold} onClick={() => wyRef.current?.format('bold')}>
              B
            </button>
            <button type="button" className="docs-tool-btn" aria-label={DOCS_COPY.docsItalic} onClick={() => wyRef.current?.format('italic')}>
              I
            </button>
            <button
              type="button"
              className="docs-tool-btn"
              aria-label={DOCS_COPY.docsInlineCode}
              onClick={() => wyRef.current?.format('inline-code')}
            >
              {'</>'}
            </button>
            <button
              type="button"
              className="docs-tool-btn"
              aria-label={DOCS_COPY.docsInsertLink}
              onClick={() => setLinkOpen(true)}
            >
              {DOCS_COPY.docsInsertLink}
            </button>
          </>
        ) : null}
        <span className="docs-tool-sep" aria-hidden="true" />
        <button type="button" className="docs-tool-btn" onClick={() => openFind(false)}>
          {DOCS_COPY.docsFindPlaceholder}
        </button>
        <span className="docs-tool-spacer" />
        <button type="button" className="docs-tool-btn" onClick={finish}>
          {DOCS_COPY.docsFinishEdit}
        </button>
      </div>
      {fallbackHint ? (
        <p className="docs-editor-hint docs-editor-fallback" role="status">
          {DOCS_COPY.docsSourceFallbackHint}
        </p>
      ) : null}
      {findOpen && mode === 'wysiwyg' ? (
        <FindBar
          replaceOpen={replaceOpen}
          query={query}
          replacement={replacement}
          total={total}
          index={index}
          titleHit={query.length > 0 && titleHasMatch(titleRef.current, query)}
          message={findMsg}
          onChangeQuery={onQueryChange}
          onChangeReplacement={setReplacement}
          onPrev={onPrev}
          onNext={onNext}
          onReplaceOne={onReplaceOne}
          onReplaceAll={onReplaceAll}
          onClose={() => setFindOpen(false)}
          onToggleReplace={() => setReplaceOpen((v) => !v)}
        />
      ) : null}
      {linkOpen ? (
        <LinkDialog
          onApply={(href) => {
            wyRef.current?.setLink(href);
            setLinkOpen(false);
          }}
          onRemove={() => {
            wyRef.current?.removeLink();
            setLinkOpen(false);
          }}
          onClose={() => setLinkOpen(false)}
        />
      ) : null}
      <div className="docs-editor-body">
        {mode === 'wysiwyg' ? (
          <WysiwygEditor
            key="wysiwyg"
            ref={wyRef}
            initial={contentRef.current}
            ariaLabel={displayTitle}
            onChange={onContentChange}
            onBlur={() => saver.current?.flush()}
            onRequestLink={() => setLinkOpen(true)}
            onOverlayChange={setSlashOpen}
            hideSelectionBar={findOpen}
          />
        ) : (
          <SourceEditor
            key="source"
            ref={srcRef}
            initial={contentRef.current}
            ariaLabel={displayTitle}
            onChange={onContentChange}
            onBlur={() => saver.current?.flush()}
          />
        )}
      </div>
    </div>
  );
}
