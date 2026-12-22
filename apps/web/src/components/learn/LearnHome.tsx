import { COPY, learnCheckLastSummary, learnMinutes, learnProgressSummary } from '../../design/copy.ts';
import type { CheckResult } from '../../domain/learn/check.ts';
import { CHAPTERS, LESSONS, lessonOrder, lessonsByChapter, suggestLesson } from '../../domain/learn/lessons.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import { IconShuffle, IconSparkles } from '../Icon.tsx';
import { LearnTriad } from './LearnTriad.tsx';

interface Props {
  progress: LearnProgress;
  lastCheck: CheckResult | null;
  onOpenLesson: (id: string) => void;
  onRandom: () => void;
  onCheck: () => void;
}

/** 学习 · 卷首与九讲地图：三问罗盘 + 三卷九讲卡片 + 学习体检入口 */
export function LearnHome({ progress, lastCheck, onOpenLesson, onRandom, onCheck }: Props) {
  const readCount = LESSONS.filter((lesson) => progress.read.includes(lesson.id)).length;
  const practicedCount = LESSONS.filter((lesson) => progress.practiced.includes(lesson.id)).length;
  const next = suggestLesson(progress.read, progress.practiced);
  const started = readCount > 0 || practicedCount > 0;
  const allRead = readCount === LESSONS.length;
  const allPracticed = practicedCount === LESSONS.length;
  const ctaLabel = !started
    ? COPY.learnStart
    : allRead && allPracticed
      ? `${COPY.learnRestart} · ${next.title}`
      : allRead
        ? `${COPY.learnPracticeNext} · ${next.title}`
        : `${COPY.learnContinue} · ${next.title}`;
  const checkSummary = lastCheck ? learnCheckLastSummary(lastCheck.dimensions) : COPY.learnCheckEntrySub;

  return (
    <div className="learn-page learn-home">
      <header className="learn-cover">
        <div className="learn-cover-copy">
          <p className="learn-cover-kicker">{COPY.learnCoverKicker}</p>
          <h1 className="learn-cover-title">
            {COPY.navLearn}
            <span className="learn-cover-mark" aria-hidden="true">
              。
            </span>
          </h1>
          <p className="learn-cover-quote">{COPY.learnQuote}</p>
          <p className="learn-cover-sub">{COPY.learnCoverSub}</p>
          <div className="learn-cover-actions">
            <button type="button" className="btn btn-primary" onClick={() => onOpenLesson(next.id)}>
              {ctaLabel}
            </button>
            <button type="button" className="btn btn-line" onClick={onRandom}>
              <IconShuffle size={14} />
              {COPY.learnRandom}
            </button>
          </div>
          <p className="learn-cover-meta tabular">{learnProgressSummary(readCount, practicedCount, LESSONS.length)}</p>
        </div>
        <div className="learn-cover-art">
          <LearnTriad />
        </div>
      </header>

      <section className="learn-atlas" aria-label={COPY.learnAtlasLabel}>
        {CHAPTERS.map((chapter) => (
          <div key={chapter.id} className="learn-chapter">
            <header className="learn-chapter-head">
              <p className="learn-chapter-ordinal">{chapter.ordinal}</p>
              <h2 className="learn-chapter-name">{chapter.name}</h2>
              <p className="learn-chapter-question">{chapter.question}</p>
              <p className="learn-chapter-blurb">{chapter.blurb}</p>
            </header>
            <ol className="learn-cards">
              {lessonsByChapter(chapter.id).map((lesson) => {
                const order = lessonOrder(lesson.id);
                const read = progress.read.includes(lesson.id);
                const practiced = progress.practiced.includes(lesson.id);
                return (
                  <li key={lesson.id}>
                    <button
                      type="button"
                      className={`learn-card${read ? ' is-read' : ''}${practiced ? ' is-practiced' : ''}`}
                      onClick={() => onOpenLesson(lesson.id)}
                    >
                      <span className="learn-card-top">
                        <span className="learn-card-no tabular">{String(order).padStart(2, '0')}</span>
                        <span className={`learn-card-state${practiced ? ' is-practiced' : read ? ' is-read' : ''}`}>
                          {practiced ? COPY.learnCardPracticed : read ? COPY.learnReadDone : learnMinutes(lesson.minutes)}
                        </span>
                      </span>
                      <span className="learn-card-title">{lesson.title}</span>
                      <span className="learn-card-sub">{lesson.subtitle}</span>
                      <span className="learn-card-tags">
                        {lesson.concepts.slice(0, 3).map((concept) => (
                          <span key={concept} className="learn-tag">
                            {concept}
                          </span>
                        ))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </section>

      <section className="learn-check-banner panel">
        <span className="learn-check-banner-badge" aria-hidden="true">
          <IconSparkles size={18} />
        </span>
        <div className="learn-check-banner-copy">
          <h2 className="learn-check-banner-title">{COPY.learnCheckTitle}</h2>
          <p className="learn-check-banner-text">{checkSummary}</p>
        </div>
        <button type="button" className="btn btn-line" onClick={onCheck}>
          {lastCheck ? COPY.learnCheckEntryHas : COPY.learnCheckEntryAction}
        </button>
      </section>
    </div>
  );
}
