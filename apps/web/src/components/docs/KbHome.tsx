/** 知识库首页（M68-01 / 设计 §3.2）：图标与名称（编辑信息）、简介、统计、最近更新 8 条与空态。 */
import { useMemo, useState } from 'react';
import type { LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash } from '../../app/router.ts';
import { kbStats, recentDocs } from '../../domain/docs/kbView.ts';
import { countChars, formatDocTime, markdownPlainText } from '../../domain/docs/markdown.ts';
import type { DocsActions } from '../../hooks/useDocsActions.ts';
import { IconEdit } from '../Icon.tsx';
import { DocsKbDialog, type KbInfoInput } from './DocsKbDialog.tsx';

interface Props {
  kb: LocalKb;
  docs: readonly LocalDoc[];
  actions: DocsActions;
  onNavigate: (hash: string) => void;
}

export function KbHome({ kb, docs, actions, onNavigate }: Props) {
  const [dialog, setDialog] = useState(false);
  const stats = useMemo(() => kbStats(docs, kb.id), [docs, kb.id]);
  const recent = useMemo(() => recentDocs(docs, kb.id, 8), [docs, kb.id]);
  const empty = stats.docCount === 0;

  const submit = (input: KbInfoInput) => {
    actions.saveKbInfo(kb.id, input);
    setDialog(false);
  };

  return (
    <div className="docs-kb-home">
      <header className="docs-kb-home-head">
        <span className="docs-kb-home-icon" aria-hidden="true">
          {kb.icon ?? '📘'}
        </span>
        <div className="docs-kb-home-title-wrap">
          <h1 className="docs-kb-home-title">{kb.title}</h1>
          <p className="docs-kb-home-stats">{DOCS_COPY.docsKbHomeStats(stats.docCount, stats.wordCount)}</p>
          {kb.description.length > 0 ? <p className="docs-kb-home-desc">{kb.description}</p> : null}
        </div>
        <button
          type="button"
          className="docs-icon-btn"
          aria-label={DOCS_COPY.docsKbEdit}
          title={DOCS_COPY.docsKbEdit}
          onClick={() => setDialog(true)}
        >
          <IconEdit size={16} />
        </button>
      </header>

      {empty ? (
        <div className="docs-empty">
          <div className="docs-empty-title">{DOCS_COPY.docsKbHomeEmpty}</div>
          <p>{DOCS_COPY.docsKbHomeEmptyHint}</p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              const doc = actions.createDocIn(kb.id, null);
              onNavigate(docsDocHash(kb.id, doc.id));
            }}
          >
            {DOCS_COPY.docsNewDoc}
          </button>
        </div>
      ) : (
        <section className="docs-kb-recent" aria-label={DOCS_COPY.docsKbRecentTitle}>
          <h2 className="docs-section-title">{DOCS_COPY.docsKbRecentTitle}</h2>
          {recent.length === 0 ? (
            <p className="docs-kb-recent-empty">{DOCS_COPY.docsKbRecentEmpty}</p>
          ) : (
            <ul className="docs-kb-recent-list">
              {recent.map((doc) => {
                const title = doc.title.trim().length > 0 ? doc.title : DOCS_COPY.docsUnnamed;
                const words = countChars(title) + countChars(markdownPlainText(doc.content));
                return (
                  <li key={doc.id}>
                    <a
                      href={docsDocHash(kb.id, doc.id)}
                      className="docs-kb-recent-item"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(docsDocHash(kb.id, doc.id));
                      }}
                    >
                      <span className="docs-kb-recent-title">{title}</span>
                      <span className="docs-kb-recent-meta">
                        {DOCS_COPY.docsWordCount(words)} · {formatDocTime(doc.updatedAt)}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {dialog ? (
        <DocsKbDialog
          mode="edit"
          initial={{ title: kb.title, description: kb.description, icon: kb.icon }}
          onClose={() => setDialog(false)}
          onSubmit={submit}
        />
      ) : null}
    </div>
  );
}