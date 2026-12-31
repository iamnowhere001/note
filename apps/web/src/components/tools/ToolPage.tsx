/** 思维工具阅读页：讲次头 + Markdown 正文（复用文档阅读器）+ 延伸阅读 + 回到你的笔记 + 上一篇/下一篇。
 *  M108-01：顶部阅读进度线、文末「读完了，标记已读」、回顶按钮与来源返回文案。 */
import { useEffect, useState } from 'react';
import { Markdown } from '../docs/Markdown.tsx';
import '../../styles/docs.css';
import { toolDocMeta, toolKicker, toolsRelatedBack } from '../../design/copy.ts';
import { ATLAS_COPY as COPY, toolsPathLine } from '../../design/learnAtlasCopy.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import { findToolContext, layerName, sectionLabelOf } from '../../domain/tools/atlasGraph.ts';
import type { BookendKind } from '../../domain/tools/atlas/bookends.ts';
import type { LoadedToolDoc } from '../../domain/tools/load.ts';
import { toolNeighbors, toolTag } from '../../domain/tools/tools.ts';
import type { ToolsCatalog } from '../../domain/tools/types.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import { IconArrowLeft, IconArrowRight, IconCheck } from '../icons/Icon.tsx';
import { BackTop } from '../shell/BackTop.tsx';
import { ToolBridge } from './ToolBridge.tsx';

interface Props {
  doc: LoadedToolDoc;
  catalog: ToolsCatalog;
  progress: LearnProgress;
  notes: NoteView[];
  now: number;
  onToggleRead: () => void;
  onMarkRead: () => void;
  onOpenTool: (id: string) => void;
  onOpenAtlas: (sectionId: string, focus?: string | null) => void;
  onOpenBookend: (kind: BookendKind, chapterKey?: string | null) => void;
  onBack: () => void;
  backLabel?: string;
  onLocate: (id: string) => void;
  onCreate: (content: string) => void;
  onGoHome: () => void;
}

export function ToolPage({
  doc,
  catalog,
  progress,
  notes,
  now,
  onToggleRead,
  onMarkRead,
  onOpenTool,
  onOpenAtlas,
  onOpenBookend,
  onBack,
  backLabel,
  onLocate,
  onCreate,
  onGoHome,
}: Props) {
  const ref = doc.ref;
  const parent = doc.parent;
  // 延伸阅读页没有独立目录项：沿用父条的标签、关键词与桥接画像
  const effectiveRef = ref ?? parent;
  const read = ref ? progress.read.includes(ref.id) : false;
  const isLinear = ref !== null && (ref.kind === 'preface' || ref.kind === 'tool' || ref.kind === 'epilogue');
  const { prev, next } = ref && isLinear ? toolNeighbors(catalog, ref.id) : { prev: null, next: null };
  const kicker = parent ? `${COPY.toolsRelatedTitle} · ${parent.title}` : ref ? toolKicker(ref) : '';
  const metaLine = effectiveRef ? toolDocMeta(effectiveRef.minutes, effectiveRef.chars) : '';
  const tag = effectiveRef ? toolTag(effectiveRef) : COPY.toolsTagDefault;
  const draftKey = parent ? `r-${doc.title}` : (ref?.id ?? doc.title);
  const backText = parent ? toolsRelatedBack(parent.lead) : (backLabel ?? COPY.toolsBackHome);
  const isBookend = ref?.kind === 'preface' || ref?.kind === 'epilogue';
  const pathRef = parent ?? ref;
  const pathContext = pathRef ? findToolContext(pathRef.sectionId, pathRef.id) : null;
  const pathText =
    pathContext && pathRef
      ? toolsPathLine(
          sectionLabelOf(pathRef.sectionId),
          pathContext.groupIndex + 1,
          layerName(pathContext.group.label),
          pathContext.indexInGroup + 1,
          pathContext.group.toolIds.length,
        )
      : '';
  const [readPct, setReadPct] = useState(0);

  useEffect(() => {
    let raf = 0;
    const sync = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      setReadPct(Math.round(ratio * 100));
    };
    const onScroll = () => {
      if (raf === 0) raf = window.requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (raf !== 0) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <article className="learn-page tools-page tools-reader-page" aria-labelledby="tool-page-title">
      <div className="tools-reader-progress" aria-hidden="true">
        <span className="tools-reader-progress-fill" style={{ transform: `scaleX(${readPct / 100})` }} />
      </div>
      <div className="learn-lesson-top">
        <button type="button" className="btn-text btn-sm learn-back" onClick={onBack}>
          <IconArrowLeft size={14} />
          {backText}
        </button>
        {ref ? (
          <button type="button" className={`learn-read-toggle${read ? ' is-read' : ''}`} aria-pressed={read} onClick={onToggleRead}>
            {read && <IconCheck size={12} />}
            {read ? COPY.learnReadDone : COPY.learnReadToggle}
          </button>
        ) : null}
      </div>

      <header className="tools-reader-head">
        <p className="tools-reader-kicker">{kicker}</p>
        <h1 id="tool-page-title" className="tools-reader-title">
          {doc.lead}
        </h1>
        {doc.sub.length > 0 ? <p className="tools-reader-sub">{doc.sub}</p> : null}
        {metaLine.length > 0 ? <p className="tools-reader-meta tabular">{metaLine}</p> : null}
        {isBookend && ref ? (
          <div className="tools-reader-pathbar">
            <span className="tools-reader-path-label">{COPY.toolsPathLabel}</span>
            <button
              type="button"
              className="tools-reader-path-link"
              onClick={() => onOpenBookend(ref.kind as BookendKind, null)}
            >
              {kicker}
              <span aria-hidden="true"> · {COPY.toolsBookendAtlasOpen} →</span>
            </button>
          </div>
        ) : pathContext && pathRef ? (
          <div className="tools-reader-pathbar">
            <button
              type="button"
              className="tools-reader-path-link"
              aria-label={`${COPY.toolsPathLabel}：${pathText} · ${COPY.toolsPathOpen}`}
              onClick={() => onOpenAtlas(pathRef.sectionId, pathRef.id)}
            >
              <span className="tools-reader-path-label">{COPY.toolsPathLabel}</span>
              <span>{pathText}</span>
              <span aria-hidden="true"> →</span>
            </button>
          </div>
        ) : null}
      </header>

      <div className="tools-reader">
        <Markdown content={doc.md} />
      </div>

      {ref ? (
        <div className="tools-read-end">
          <button
            type="button"
            className={`tools-read-end-btn${read ? ' is-read' : ''}`}
            aria-pressed={read}
            onClick={onToggleRead}
          >
            {read ? <IconCheck size={12} /> : null}
            {read ? COPY.learnReadDone : COPY.toolsReadEnd}
          </button>
        </div>
      ) : null}

      {doc.related.length > 0 ? (
        <section className="tools-related" aria-labelledby="tool-related-title">
          <h2 id="tool-related-title">{COPY.toolsRelatedTitle}</h2>
          <p className="tools-related-sub">{COPY.toolsRelatedSub}</p>
          <ul className="tools-related-list">
            {doc.related.map((item) => (
              <li key={item.id}>
                <a
                  href={`#/learn/${encodeURIComponent(item.id)}`}
                  className="tools-related-link"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenTool(item.id);
                  }}
                >
                  <span>{item.title}</span>
                  <span aria-hidden="true">→</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {effectiveRef ? (
        <ToolBridge
          key={draftKey}
          draftKey={draftKey}
          keywords={effectiveRef.keywords}
          profile={effectiveRef.profile}
          tag={tag}
          notes={notes}
          now={now}
          onLocate={onLocate}
          onCreate={onCreate}
          onGoHome={onGoHome}
        />
      ) : null}

      {isLinear ? (
        <footer className="learn-pager">
          {prev ? (
            <button type="button" className="learn-pager-btn" onClick={() => onOpenTool(prev.id)}>
              <span className="learn-pager-label"><IconArrowLeft size={14} />{COPY.toolsPrev}</span>
              <span className="learn-pager-title">{prev.lead}</span>
            </button>
          ) : (
            <span className="learn-pager-spacer" aria-hidden="true" />
          )}
          {next ? (
            <button
              type="button"
              className="learn-pager-btn is-next"
              onClick={() => {
                if (!read) onMarkRead();
                onOpenTool(next.id);
              }}
            >
              <span className="learn-pager-label">{COPY.toolsNext}<IconArrowRight size={14} /></span>
              <span className="learn-pager-title">{next.lead}</span>
            </button>
          ) : (
            <button
              type="button"
              className="learn-pager-btn is-next"
              onClick={() => {
                if (!read) onMarkRead();
                onBack();
              }}
            >
              <span className="learn-pager-label">{COPY.toolsAllDone}</span>
              <span className="learn-pager-title">{COPY.toolsFinish}</span>
            </button>
          )}
        </footer>
      ) : (
        <footer className="learn-pager">
          <span className="learn-pager-spacer" aria-hidden="true" />
          <button type="button" className="learn-pager-btn is-next" onClick={onBack}>
            <span className="learn-pager-title">{backText}</span>
          </button>
        </footer>
      )}
      <BackTop />
    </article>
  );
}