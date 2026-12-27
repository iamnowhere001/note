/** 卷首 / 尾声拆解页：章节导航 + 原文摘录 + 拆解正文 + 原生模块 + 九板块关联总表。
 *  引文原文与九板块关联理由都来自 bookends.ts；本组件只负责阅读组织与交互。 */
import { useEffect, useState } from 'react';
import { ATLAS_COPY as COPY, bookendChapterKicker, bookendChapterNo } from '../../design/learnAtlasCopy.ts';
import { sectionLabelOf } from '../../domain/tools/atlasGraph.ts';
import {
  BOOKEND_SECTION_LINKS,
  bookendAtlas,
  bookendChapter,
  chapterSectionReasons,
  type BookendKind,
} from '../../domain/tools/atlas/bookends.ts';
import { loadToolsCatalog, peekToolsCatalog } from '../../domain/tools/load.ts';
import { findToolRef } from '../../domain/tools/tools.ts';
import type { ToolsCatalog } from '../../domain/tools/types.ts';
import { IconArrowLeft } from '../icons/Icon.tsx';
import { EpilogueModule, PrefaceModule } from './BookendModules.tsx';

export interface BookendAtlasProps {
  catalog: ToolsCatalog;
  kind: BookendKind;
  chapterKey: string | null;
  onOpenTool: (id: string) => void;
  onOpenSection: (sectionId: string, focus?: string | null) => void;
  onOpenBookend: (kind: BookendKind, chapterKey?: string | null) => void;
  onOpenOverview: () => void;
}

export function BookendAtlasView(props: Omit<BookendAtlasProps, 'catalog'>) {
  const [catalog, setCatalog] = useState<ToolsCatalog | null>(() => peekToolsCatalog());
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (catalog) return;
    let alive = true;
    setFailed(false);
    loadToolsCatalog()
      .then((data) => {
        if (alive) setCatalog(data);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt, catalog]);

  if (catalog) return <BookendAtlas catalog={catalog} {...props} />;
  return (
    <div className="learn-page tools-page">
      <div className="tools-state" role={failed ? 'alert' : 'status'}>
        {failed ? (
          <>
            <p>{COPY.toolsLoadError}</p>
            <button type="button" className="btn btn-line btn-sm" onClick={() => setAttempt((n) => n + 1)}>
              {COPY.toolsRetry}
            </button>
          </>
        ) : (
          <p>{COPY.toolsLoading}</p>
        )}
      </div>
    </div>
  );
}

export function BookendAtlas({
  catalog,
  kind,
  chapterKey,
  onOpenTool,
  onOpenSection,
  onOpenBookend,
  onOpenOverview,
}: BookendAtlasProps) {
  const atlas = bookendAtlas(kind);
  const chapter = bookendChapter(kind, chapterKey);
  const isPreface = kind === 'preface';
  const sourceLabel = isPreface ? COPY.bookendReadPreface : COPY.bookendReadEpilogue;
  const reasons = chapterSectionReasons(kind, chapter);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [kind, chapter.key]);

  return (
    <article className="learn-page tools-page bk-page">
      <div className="bk-topbar">
        <button type="button" className="btn-text btn-sm learn-back" onClick={onOpenOverview}>
          <IconArrowLeft size={14} />
          {COPY.bookendBackOverview}
        </button>
        <button type="button" className="btn btn-line btn-sm bk-source-btn" onClick={() => onOpenTool(atlas.sourceId)}>
          {sourceLabel} →
        </button>
      </div>

      <header className="bk-cover">
        <p className="fd-kicker">{atlas.kicker}</p>
        <h1 className="bk-title">{atlas.title}</h1>
        <p className="bk-sub">{atlas.subtitle}</p>
        <p className="bk-intro">{atlas.intro}</p>
      </header>

      <div className="bk-layout">
        <nav className="bk-rail" aria-label={COPY.bookendChapterNavAria}>
          <div className="bk-switch" role="tablist" aria-label={COPY.toolsBookendsAria}>
            <button
              type="button"
              role="tab"
              className={`bk-switch-btn${isPreface ? ' is-active' : ''}`}
              aria-selected={isPreface}
              onClick={() => onOpenBookend('preface', null)}
            >
              {COPY.toolsPrefaceTag}
            </button>
            <button
              type="button"
              role="tab"
              className={`bk-switch-btn${!isPreface ? ' is-active' : ''}`}
              aria-selected={!isPreface}
              onClick={() => onOpenBookend('epilogue', null)}
            >
              {COPY.toolsEpilogueTag}
            </button>
          </div>
          <ol className="bk-chapters">
            {atlas.chapters.map((item) => {
              const active = item.key === chapter.key;
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    className={`bk-chapter-btn${active ? ' is-active' : ''}`}
                    aria-current={active ? 'step' : undefined}
                    onClick={() => onOpenBookend(kind, item.key)}
                  >
                    <span className="bk-chapter-no tabular">{bookendChapterNo(item.no)}</span>
                    <span className="bk-chapter-name">{item.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="bk-rail-note">{isPreface ? COPY.bookendReadPreface : COPY.bookendReadEpilogue}</p>
        </nav>

        <main className="bk-main">
          <article className="bk-chapter" id={`bk-chapter-${chapter.key}`}>
            <header className="bk-chapter-head">
              <p className="bk-chapter-kicker">{bookendChapterKicker(atlas.kicker, chapter.no, atlas.chapters.length)}</p>
              <h2 className="bk-chapter-title">{chapter.title}</h2>
              <p className="bk-chapter-lead">{chapter.lead}</p>
            </header>

            <blockquote className="bk-quote">
              <span className="bk-quote-label">{COPY.bookendOriginalQuote}</span>
              <p>{chapter.quote}</p>
              <cite>{chapter.quoteNote}</cite>
            </blockquote>

            <div className="bk-prose">
              {chapter.paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>

            {isPreface ? (
              <PrefaceModule
                chapterKey={chapter.key}
                catalog={catalog}
                onOpenSection={onOpenSection}
                onOpenTool={onOpenTool}
              />
            ) : (
              <EpilogueModule
                chapterKey={chapter.key}
                catalog={catalog}
                onOpenTool={onOpenTool}
              />
            )}

            {chapter.key !== 'nine' ? (
              <section className="bk-related" aria-labelledby="bk-related-title">
                <h3 id="bk-related-title" className="bk-sub-title">{COPY.bookendRelatedTitle}</h3>
                <p className="bk-sub-desc">{COPY.bookendRelatedSub}</p>
                <ul className="bk-related-list">
                  {reasons.map((item) => (
                    <li key={item.sectionId}>
                      <button
                        type="button"
                        className="bk-related-link"
                        onClick={() => onOpenSection(item.sectionId)}
                      >
                        {sectionLabelOf(item.sectionId)}
                        <span aria-hidden="true"> →</span>
                      </button>
                      <p className="bk-related-reason">{item.reason}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {chapter.toolIds.length > 0 ? (
              <section className="bk-tools" aria-labelledby="bk-tools-title">
                <h3 id="bk-tools-title" className="bk-sub-title">{COPY.bookendToolsTitle}</h3>
                <div className="bk-tool-chips">
                  {chapter.toolIds.map((toolId) => {
                    const ref = findToolRef(catalog, toolId);
                    if (!ref) return null;
                    return (
                      <button
                        key={toolId}
                        type="button"
                        className="bk-tool-chip"
                        onClick={() => onOpenTool(toolId)}
                      >
                        <span className="tabular">{toolId}</span>
                        {ref.lead}
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null}
          </article>

          <BookendMatrix kind={kind} onOpenSection={onOpenSection} />
        </main>
      </div>
    </article>
  );
}

function BookendMatrix({
  kind,
  onOpenSection,
}: {
  kind: BookendKind;
  onOpenSection: (sectionId: string) => void;
}) {
  return (
    <section className="bk-matrix" aria-labelledby="bk-matrix-title">
      <h2 id="bk-matrix-title" className="bk-matrix-title">{COPY.bookendMatrixTitle}</h2>
      <p className="bk-matrix-desc">{COPY.bookendMatrixSub}</p>
      <div className="bk-matrix-head" aria-hidden="true">
        <span>{COPY.bookendMatrixSection}</span>
        <span className={kind === 'preface' ? 'is-current' : undefined}>{COPY.bookendMatrixPreface}</span>
        <span className={kind === 'epilogue' ? 'is-current' : undefined}>{COPY.bookendMatrixEpilogue}</span>
      </div>
      <ul className="bk-matrix-rows">
        {BOOKEND_SECTION_LINKS.map((link) => (
          <li key={link.sectionId} className="bk-matrix-row">
            <button
              type="button"
              className="bk-matrix-section"
              onClick={() => onOpenSection(link.sectionId)}
            >
              {sectionLabelOf(link.sectionId)}
              <span aria-hidden="true"> →</span>
            </button>
            <p className={`bk-matrix-cell${kind === 'preface' ? ' is-current' : ''}`}>{link.preface.reason}</p>
            <p className={`bk-matrix-cell${kind === 'epilogue' ? ' is-current' : ''}`}>{link.epilogue.reason}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

