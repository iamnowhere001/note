import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  COPY,
  learnBridgeCount,
  learnBridgeMore,
  learnDotsAria,
  learnKicker,
  learnLessonMeta,
  learnPracticeTime,
} from '../../design/copy.ts';
import { bridgeSnippet, countBridgeMatches, lessonProfileText, pickBridgeNotes, splitHighlights } from '../../domain/learn/bridge.ts';
import { LESSONS, chapterOf, lessonNeighbors, lessonOrder, lessonTag } from '../../domain/learn/lessons.ts';
import type { LearnLesson as Lesson } from '../../domain/learn/types.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import { readLessonDraft, saveLessonDraft } from '../../domain/learn/progress.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import { formatMonthDayTime } from '../../domain/notes/view.ts';
import { IconArrowLeft, IconArrowRight, IconCheck, IconChevron, IconSparkles } from '../icons/Icon.tsx';
import { LearnFigure } from './LearnFigure.tsx';

interface Props {
  lesson: Lesson;
  progress: LearnProgress;
  notes: NoteView[];
  now: number;
  onToggleRead: () => void;
  onMarkRead: () => void;
  onTogglePracticed: () => void;
  onOpenLesson: (id: string) => void;
  onBack: () => void;
  onLocate: (id: string) => void;
  onCreate: (content: string) => void;
  onGoHome: () => void;
}

/** 行内加粗：正文里的 `**重点**` 渲染为 strong */
function Inline({ text }: { text: string }) {
  const parts = text.split('**');
  return (
    <>
      {parts.map((part, index) => (index % 2 === 1 ? <strong key={index}>{part}</strong> : part))}
    </>
  );
}

/** 讲义阅读页：核心命题 → 正文 → 图示 → 金句 → 带走三件事 → 工具的反身 → 试一试 → 回到你的笔记 → 写一张笔记 → 上一讲/下一讲 */
export function LearnLesson({
  lesson,
  progress,
  notes,
  now,
  onToggleRead,
  onMarkRead,
  onTogglePracticed,
  onOpenLesson,
  onBack,
  onLocate,
  onCreate,
  onGoHome,
}: Props) {
  const chapter = chapterOf(lesson.chapter);
  const order = lessonOrder(lesson.id);
  const total = LESSONS.length;
  const read = progress.read.includes(lesson.id);
  const practiced = progress.practiced.includes(lesson.id);
  const { prev, next } = lessonNeighbors(lesson.id);
  // 桥接：本机向量相似度召回 + 关键词作为解释与高亮（R5）；画像文本按讲次固定
  const profileText = useMemo(() => lessonProfileText(lesson), [lesson]);
  const hits = useMemo(() => pickBridgeNotes(notes, lesson.bridgeKeywords, 3, profileText), [notes, lesson, profileText]);
  const totalMatches = useMemo(
    () => countBridgeMatches(notes, lesson.bridgeKeywords, profileText),
    [notes, lesson, profileText],
  );
  const readCount = LESSONS.filter((item) => progress.read.includes(item.id)).length;
  const [draft, setDraft] = useState(() => readLessonDraft(lesson.id));
  const [writeState, setWriteState] = useState<'idle' | 'done' | 'failed'>('idle');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const inputId = `learn-write-${lesson.id}`;

  const commit = () => {
    const text = draft.trim();
    if (!text) return;
    try {
      // 练习卡带讲次标签（学习/<讲名>）：标签树里可按讲次找回，默认 7 天后自然进入每日回顾候选
      onCreate(`${text}\n\n#${lessonTag(lesson.title)}`);
      setDraft('');
      saveLessonDraft(lesson.id, '');
      setWriteState('done');
    } catch {
      setWriteState('failed');
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    commit();
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || (!event.metaKey && !event.ctrlKey) || event.nativeEvent.isComposing) return;
    event.preventDefault();
    commit();
  };

  const focusWrite = () => {
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({ block: 'center' });
  };

  return (
    <article className="learn-page learn-lesson" aria-labelledby="learn-lesson-title">
      <div className="learn-lesson-top">
        <button type="button" className="btn-text btn-sm learn-back" onClick={onBack}>
          <IconArrowLeft size={14} />
          {COPY.learnBackMap}
        </button>
        <span className="learn-dots" role="img" aria-label={learnDotsAria(order, total, readCount)}>
          {LESSONS.map((item) => {
            const cls = item.id === lesson.id ? ' is-current' : progress.read.includes(item.id) ? ' is-read' : '';
            return <span key={item.id} className={`learn-dot${cls}`} />;
          })}
        </span>
      </div>

      <header className="learn-lesson-head">
        <p className="learn-lesson-kicker">{learnKicker(chapter.ordinal, chapter.name, order)}</p>
        <h1 id="learn-lesson-title" className="learn-lesson-title">
          {lesson.title}
        </h1>
        <p className="learn-lesson-sub">{lesson.subtitle}</p>
        <div className="learn-lesson-meta">
          <span className="tabular">{learnLessonMeta(order, total, lesson.minutes)}</span>
          <button
            type="button"
            className="learn-read-toggle"
            aria-pressed={read}
            onClick={onToggleRead}
          >
            {read && <IconCheck size={12} />}
            {read ? COPY.learnReadDone : COPY.learnReadToggle}
          </button>
        </div>
        <ul className="learn-concepts" aria-label={COPY.learnConceptsLabel}>
          {lesson.concepts.map((concept) => (
            <li key={concept} className="learn-tag">
              {concept}
            </li>
          ))}
        </ul>
      </header>

      <section className="learn-thesis" aria-label={COPY.learnThesisLabel}>
        <span className="learn-thesis-label">{COPY.learnThesisLabel}</span>
        <p>{lesson.thesis}</p>
      </section>

      {lesson.sections.map((section) => (
        <section key={section.heading} className="learn-sec">
          <h2>{section.heading}</h2>
          {section.paragraphs.map((paragraph, index) => (
            <p key={index}>
              <Inline text={paragraph} />
            </p>
          ))}
        </section>
      ))}

      <LearnFigure figure={lesson.figure} />

      {lesson.quote && (
        <blockquote className="learn-quote">
          <p>{lesson.quote.text}</p>
          <footer className="learn-quote-note">—— {lesson.quote.note}</footer>
        </blockquote>
      )}

      <section className="learn-takeaways" aria-labelledby="learn-takeaways-title">
        <h2 id="learn-takeaways-title">{COPY.learnTakeaways}</h2>
        <ol>
          {lesson.takeaways.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </section>

      <aside className="learn-toolnote">
        <span className="learn-toolnote-label">
          <IconSparkles size={12} />
          {COPY.learnToolNote}
        </span>
        <p>{lesson.toolNote}</p>
      </aside>

      <section className="learn-practice" aria-labelledby="learn-practice-title">
        <header className="learn-practice-head">
          <div>
            <p className="learn-practice-kicker">{COPY.learnPracticeKicker}</p>
            <h2 id="learn-practice-title">{lesson.practice.title}</h2>
          </div>
          <span className="learn-practice-minutes tabular">{learnPracticeTime(lesson.practice.minutes)}</span>
        </header>
        <ol className="learn-practice-steps">
          {lesson.practice.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <button
          type="button"
          className="btn btn-line btn-sm learn-practice-toggle"
          aria-pressed={practiced}
          onClick={onTogglePracticed}
        >
          {practiced && <IconCheck size={14} />}
          {practiced ? COPY.learnPracticeDoneOn : COPY.learnPracticeDone}
        </button>
      </section>

      <section className="learn-bridge" aria-labelledby="learn-bridge-title">
        <div className="learn-bridge-head">
          <div>
            <h2 id="learn-bridge-title">{COPY.learnBridgeTitle}</h2>
            <p className="learn-bridge-sub">{COPY.learnBridgeSub}</p>
          </div>
          {totalMatches > 0 && <span className="learn-bridge-count tabular">{learnBridgeCount(totalMatches)}</span>}
        </div>
        {hits.length === 0 ? (
          <div className="learn-bridge-empty">
            <p>{COPY.learnBridgeEmpty}</p>
            <button type="button" className="btn-text btn-sm" onClick={focusWrite}>
              {COPY.learnBridgeEmptyAction}
            </button>
          </div>
        ) : (
          <>
            <ul className="learn-bridge-list">
              {hits.map((hit) => {
                const snippet = bridgeSnippet(hit.note.content, hit.matched, 112);
                return (
                  <li key={hit.note.id}>
                    <button type="button" className="learn-bridge-item" onClick={() => onLocate(hit.note.id)}>
                      <span className="learn-bridge-meta">
                        <span className="tabular">{formatMonthDayTime(hit.note.createdAt, now)}</span>
                        <span className="learn-bridge-hits">{hit.matched.slice(0, 3).join(' · ') || COPY.learnBridgeRelated}</span>
                      </span>
                      <span className="learn-bridge-snippet">
                        {splitHighlights(snippet, hit.matched).map((segment, index) =>
                          segment.hit ? (
                            <mark key={index} className="learn-mark">
                              {segment.text}
                            </mark>
                          ) : (
                            <span key={index}>{segment.text}</span>
                          ),
                        )}
                      </span>
                      <IconChevron size={14} className="learn-bridge-chevron" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {totalMatches > hits.length && (
              <p className="learn-bridge-more">{learnBridgeMore(totalMatches, hits.length)}</p>
            )}
          </>
        )}
      </section>

      <section className="learn-write" aria-labelledby="learn-write-title">
        <h2 id="learn-write-title">{COPY.learnWriteTitle}</h2>
        <p className="learn-write-prompt">{lesson.practice.prompt}</p>
        <form onSubmit={submit}>
          <label htmlFor={inputId} className="sr-only">
            {COPY.learnWriteTitle}
          </label>
          <textarea
            id={inputId}
            ref={inputRef}
            className="field learn-write-input"
            rows={3}
            value={draft}
            placeholder={COPY.learnWritePlaceholder}
            onChange={(event) => {
              const value = event.target.value;
              setDraft(value);
              saveLessonDraft(lesson.id, value);
              if (writeState !== 'idle') setWriteState('idle');
            }}
            onKeyDown={onInputKeyDown}
          />
          <div className="learn-write-bar">
            <span className="learn-write-hint">{COPY.learnWriteHint}</span>
            <button type="submit" className="btn btn-primary btn-sm" disabled={draft.trim().length === 0}>
              {COPY.learnWriteSubmit}
            </button>
          </div>
          {writeState !== 'idle' && (
            <p className={`learn-write-status${writeState === 'failed' ? ' is-failed' : ''}`} role="status" aria-live="polite">
              {writeState === 'done' ? COPY.learnWriteDone : COPY.learnWriteFailed}
              {writeState === 'done' && (
                <button type="button" className="btn-text btn-sm" onClick={onGoHome}>
                  {COPY.learnWriteView}
                </button>
              )}
            </p>
          )}
        </form>
      </section>

      <footer className="learn-pager">
        {prev ? (
          <button type="button" className="learn-pager-btn" onClick={() => onOpenLesson(prev.id)}>
            <span className="learn-pager-label"><IconArrowLeft size={14} />{COPY.learnPrev}</span>
            <span className="learn-pager-title">{prev.title}</span>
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
              onOpenLesson(next.id);
            }}
          >
            <span className="learn-pager-label">{COPY.learnNext}<IconArrowRight size={14} /></span>
            <span className="learn-pager-title">{next.title}</span>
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
            <span className="learn-pager-label">{COPY.learnAllDone}</span>
            <span className="learn-pager-title">{COPY.learnFinish}</span>
          </button>
        )}
      </footer>
    </article>
  );
}
