/** 思维工具阅读页：讲次头 + Markdown 正文（复用文档阅读器）+ 延伸阅读 + 回到你的笔记 + 上一篇/下一篇。 */
import { Markdown } from '../docs/Markdown.tsx';
import '../../styles/docs.css';
import {
  COPY,
  toolDocMeta,
  toolKicker,
  toolsRelatedBack,
} from '../../design/copy.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import type { LoadedToolDoc } from '../../domain/tools/load.ts';
import { toolNeighbors, toolTag } from '../../domain/tools/tools.ts';
import type { ToolsCatalog } from '../../domain/tools/types.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import { IconArrowLeft, IconCheck } from '../icons/Icon.tsx';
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
  onBack: () => void;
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
  onBack,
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

  return (
    <article className="learn-page tools-page tools-reader-page" aria-labelledby="tool-page-title">
      <div className="learn-lesson-top">
        <button type="button" className="btn-text btn-sm learn-back" onClick={onBack}>
          <IconArrowLeft size={14} />
          {parent ? toolsRelatedBack(parent.lead) : COPY.toolsBackHome}
        </button>
        {ref ? (
          <button type="button" className={`learn-read-toggle${read ? ' is-read' : ''}`} aria-pressed={read} onClick={onToggleRead}>
            {read && <IconCheck size={13} />}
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
      </header>

      <div className="tools-reader">
        <Markdown content={doc.md} />
      </div>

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
              <span className="learn-pager-label">← {COPY.toolsPrev}</span>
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
              <span className="learn-pager-label">{COPY.toolsNext} →</span>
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
            <span className="learn-pager-title">{parent ? toolsRelatedBack(parent.lead) : COPY.toolsBackHome}</span>
          </button>
        </footer>
      )}
    </article>
  );
}