/**
 * 笔记卡片正文区：标签行、可折叠正文（超 5 行显示展开/收起）、相关线索、
 * 附件、定位按钮与按需加载的批注区。只负责呈现，状态由 useMemoCardController 提供。
 */
import { lazy, Suspense, type RefObject } from 'react';
import type { TagRef } from '@note/core';
import { COPY, relatedSharedTagTitle, tagLinkTitle } from '../../design/copy.ts';
import type { AnnotationInput } from '../../domain/ai/annotation.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import { RichContent } from '../rich/RichContent.tsx';
import { AttachmentGrid } from './AttachmentGrid.tsx';
import { IconSpark } from '../icons/Icon.tsx';

// 批注按需加载：时间线在首屏，AnnotationNote / 入口模块都不进入口静态闭包（ADR-0033 §5.2）
const AnnotationNoteLazy = lazy(() =>
  import('../review/AnnotationNote.tsx').then((m) => ({ default: m.AnnotationNote })),
);
const AnnotationEntryLazy = lazy(() =>
  import('../review/AnnotationEntry.tsx').then((m) => ({ default: m.AnnotationEntry })),
);

export interface MemoRelation {
  percent: number;
  sharedTags: readonly string[];
  clues?: readonly string[];
}

interface Props {
  note: NoteView;
  now: number;
  body: string;
  tags: TagRef[];
  bodyClampRef: RefObject<HTMLDivElement | null>;
  collapsed: boolean;
  overflows: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  selecting: boolean;
  relation?: MemoRelation;
  aiReason?: string;
  onTag: (name: string) => void;
  onLocate?: (id: string) => void;
  annotationEntry: 'menu' | 'inline' | 'none';
  annotOpen: boolean;
  annotInput: AnnotationInput;
  onCloseAnnot: () => void;
}

export function MemoCardBody({
  note,
  now,
  body,
  tags,
  bodyClampRef,
  collapsed,
  overflows,
  expanded,
  onToggleExpand,
  selecting,
  relation,
  aiReason,
  onTag,
  onLocate,
  annotationEntry,
  annotOpen,
  annotInput,
  onCloseAnnot,
}: Props) {
  return (
    <>
      {tags.length > 0 && (
        <div className="memo-tags">
          {tags.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => onTag(t.name)}
              className={`tag-inline${relation?.sharedTags.includes(t.key) ? ' is-shared' : ''}`}
              title={relation?.sharedTags.includes(t.key) ? relatedSharedTagTitle(t.name) : tagLinkTitle(t.name)}
            >
              {t.text}
            </button>
          ))}
        </div>
      )}
      {aiReason && (
        <p className="memo-ai-reason">
          <IconSpark size={12} />
          {aiReason}
        </p>
      )}
      {body.length > 0 && (
        <div className={`memo-content memo-body${selecting ? ' is-selectable' : ''}`}>
          <div ref={bodyClampRef} className={collapsed ? `clamp-5${overflows ? ' memo-clamp' : ''}` : undefined}>
            <RichContent className="memo-rich-body" content={body} />
          </div>
          {overflows && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={onToggleExpand}
              className="mt-2 inline-flex items-center text-[12.5px] text-[var(--accent)] transition-colors hover:text-[var(--accent-hover)]"
            >
              {expanded ? COPY.collapse : COPY.tagExpand}
            </button>
          )}
        </div>
      )}
      {relation && (relation.clues?.length ?? 0) > 0 && (
        <div className="memo-clues">
          <span className="memo-clues-label">{COPY.relatedCluesLabel}</span>
          {(relation.clues ?? []).slice(0, 2).map((clue) => (
            <span key={clue} className="memo-clue-chip" title={COPY.relatedClueChipHint}>
              {clue}
            </span>
          ))}
        </div>
      )}
      {note.attachmentIds.length > 0 && <AttachmentGrid ids={note.attachmentIds} selectable={selecting} />}
      {onLocate && (
        <button
          type="button"
          onClick={() => onLocate(note.id)}
          className="memo-locate mt-2 inline-flex items-center text-[12px] tracking-[0.02em] text-[var(--ink-muted)] transition-colors hover:text-[var(--accent)]"
        >
          {COPY.reviewLocate}
        </button>
      )}
      {annotationEntry === 'menu' && annotOpen ? (
        <Suspense fallback={null}>
          <AnnotationNoteLazy
            input={annotInput}
            label={COPY.annotLabel}
            now={now}
            className="annot-embedded"
            autoAsk
            onCollapse={onCloseAnnot}
          />
        </Suspense>
      ) : null}
      {annotationEntry === 'inline' ? (
        <Suspense fallback={null}>
          <AnnotationEntryLazy input={annotInput} now={now} className="mt-2" />
        </Suspense>
      ) : null}
    </>
  );
}
