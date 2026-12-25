import { useEffect, useMemo, useRef, useState } from 'react';
import {
  COPY,
  learnCheckInsight,
  learnCheckPercent,
  learnCheckProgress,
  learnCheckQuestionMeta,
  learnCheckReadFirst,
  learnCheckTakenAt,
} from '../../design/copy.ts';
import {
  CHECK_DIMENSIONS,
  CHECK_QUESTIONS,
  checkHighlights,
  readCheckRecord,
  saveCheckRecord,
  scoreCheck,
  type CheckResult,
} from '../../domain/learn/check.ts';
import { LESSONS, getLesson, lessonOrder } from '../../domain/learn/lessons.ts';
import { formatMonthDayTime } from '../../domain/notes/view.ts';
import { IconArrowLeft, IconChevron, IconSparkles } from '../icons/Icon.tsx';

interface Props {
  now: number;
  onOpenLesson: (id: string) => void;
  onBack: () => void;
}

type Mode = 'intro' | 'quiz' | 'result';

/** 学习体检：九道情境题 → 三问画像 + 最值得先读的三讲；结果只存本机（note.learn.check） */
export function LearnCheck({ now, onOpenLesson, onBack }: Props) {
  const initial = useMemo<{ result: CheckResult; at: number } | null>(() => {
    const record = readCheckRecord();
    return record ? { result: scoreCheck(record.answers), at: record.at } : null;
  }, []);
  const [mode, setMode] = useState<Mode>(initial ? 'result' : 'intro');
  const [result, setResult] = useState<CheckResult | null>(initial?.result ?? null);
  const [takenAt, setTakenAt] = useState<number>(initial?.at ?? 0);
  const [answers, setAnswers] = useState<Array<number | undefined>>(() => CHECK_QUESTIONS.map(() => undefined));
  const [step, setStep] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (mode === 'quiz') headingRef.current?.focus({ preventScroll: true });
    if (mode === 'result') resultRef.current?.focus({ preventScroll: true });
  }, [mode, step]);

  const select = (optionIndex: number) => {
    setAnswers((prev) => prev.map((value, index) => (index === step ? optionIndex : value)));
  };

  const finish = () => {
    const filled = CHECK_QUESTIONS.map((_, index) => answers[index] ?? 0);
    const nextResult = scoreCheck(filled);
    const at = Date.now();
    saveCheckRecord(filled, at);
    setResult(nextResult);
    setTakenAt(at);
    setMode('result');
  };

  const goNext = () => {
    if (answers[step] === undefined) return;
    if (step === CHECK_QUESTIONS.length - 1) finish();
    else setStep(step + 1);
  };

  const restart = () => {
    // 旧结果先保留：中途退出还能回到上次画像，答完新的一轮才会覆盖
    setAnswers(CHECK_QUESTIONS.map(() => undefined));
    setStep(0);
    setResult(null);
    setTakenAt(0);
    setMode('quiz');
  };

  const backButton = (
    <button type="button" className="btn-text btn-sm learn-back" onClick={onBack}>
      <IconArrowLeft size={14} />
      {COPY.learnBackMap}
    </button>
  );

  if (mode === 'intro') {
    return (
      <div className="learn-page learn-check">
        <div className="learn-check-top">{backButton}</div>
        <section className="learn-check-intro panel">
          <span className="learn-check-badge" aria-hidden="true">
            <IconSparkles size={20} />
          </span>
          <p className="learn-check-kicker">{COPY.learnCheckTitle}</p>
          <h1 className="learn-check-title">{COPY.learnCheckIntroTitle}</h1>
          <p className="learn-check-meta">{COPY.learnCheckIntroMeta}</p>
          <p className="learn-check-body">{COPY.learnCheckIntroBody}</p>
          <ul className="learn-check-dims" aria-label={COPY.learnCheckDimsLabel}>
            {CHECK_DIMENSIONS.map((dim) => (
              <li key={dim.id} className="learn-dim-chip">
                {dim.label}
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-primary" onClick={() => setMode('quiz')}>
            {COPY.learnCheckStart}
          </button>
        </section>
      </div>
    );
  }

  if (mode === 'quiz') {
    const question = CHECK_QUESTIONS[step]!;
    const picked = answers[step];
    const last = step === CHECK_QUESTIONS.length - 1;
    const width = `${Math.round(((step + 1) / CHECK_QUESTIONS.length) * 100)}%`;
    return (
      <div className="learn-page learn-check">
        <div className="learn-check-top">
          {backButton}
          <span className="learn-check-progress tabular">{learnCheckProgress(step + 1, CHECK_QUESTIONS.length)}</span>
        </div>
        <div className="learn-progress-track" aria-hidden="true">
          <span className="learn-progress-fill" style={{ width }} />
        </div>
        <section key={step} className="learn-quiz animate-in">
          <h1 ref={headingRef} tabIndex={-1} id="learn-quiz-prompt" className="learn-quiz-prompt">
            {question.prompt}
          </h1>
          <div className="learn-options" role="radiogroup" aria-labelledby="learn-quiz-prompt">
            {question.options.map((option, index) => (
              <label key={option.text} className={`learn-option${picked === index ? ' is-picked' : ''}`}>
                <input
                  type="radio"
                  className="learn-option-input"
                  name={`learn-q-${step}`}
                  value={index}
                  checked={picked === index}
                  onChange={() => select(index)}
                />
                <span className="learn-option-key tabular" aria-hidden="true">
                  {String.fromCharCode(65 + index)}
                </span>
                <span className="learn-option-text">{option.text}</span>
              </label>
            ))}
          </div>
        </section>
        <div className="learn-quiz-nav">
          <button type="button" className="btn btn-line" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
            {COPY.learnCheckPrev}
          </button>
          <button type="button" className="btn btn-primary" onClick={goNext} disabled={picked === undefined}>
            {last ? COPY.learnCheckFinish : COPY.learnCheckNext}
          </button>
        </div>
      </div>
    );
  }

  const summary = result ?? scoreCheck([]);
  const { best, weakest } = checkHighlights(summary.dimensions);
  const insight = learnCheckInsight(best, weakest);
  const firstLesson = getLesson(summary.recommended[0]?.lessonId) ?? LESSONS[0]!;
  return (
    <div className="learn-page learn-check">
      <div className="learn-check-top">
        {backButton}
        <span className="learn-check-progress">{COPY.learnCheckTitle}</span>
      </div>
      <header className="learn-result-head animate-in">
        <h1 ref={resultRef} tabIndex={-1} className="learn-result-title">
          {COPY.learnCheckResultTitle}
        </h1>
        <p className="learn-result-sub">{COPY.learnCheckResultSub}</p>
        <p className="learn-result-insight">{insight}</p>
        {takenAt > 0 && <p className="learn-result-at tabular">{learnCheckTakenAt(formatMonthDayTime(takenAt, now))}</p>}
      </header>

      <div className="learn-result-dims">
        {summary.dimensions.map((dim) => (
          <div key={dim.id} className="learn-dim">
            <div className="learn-dim-head">
              <span className="learn-dim-label">{dim.label}</span>
              <span className="learn-dim-level tabular">
                {dim.level} · {learnCheckPercent(dim.percent)}
              </span>
            </div>
            <div
              className="learn-bar-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={dim.percent}
              aria-label={`${dim.label}：${dim.level}`}
            >
              <span className="learn-bar-fill" style={{ width: `${dim.percent}%` }} />
            </div>
            <p className="learn-dim-blurb">{dim.blurb}</p>
          </div>
        ))}
      </div>

      <section className="learn-result-recs" aria-labelledby="learn-recs-title">
        <h2 id="learn-recs-title" className="learn-result-recs-title">
          {COPY.learnCheckRecommendedTitle}
        </h2>
        <ol className="learn-recs">
          {summary.recommended.map((rec) => {
            const lesson = getLesson(rec.lessonId);
            if (!lesson) return null;
            const order = lessonOrder(lesson.id);
            const question = CHECK_QUESTIONS[rec.questionIndex];
            return (
              <li key={rec.lessonId}>
                <button type="button" className="learn-rec" onClick={() => onOpenLesson(lesson.id)}>
                  <span className="learn-rec-no tabular">{String(order).padStart(2, '0')}</span>
                  <span className="learn-rec-body">
                    <span className="learn-rec-title">{lesson.title}</span>
                    <span className="learn-rec-sub">{lesson.subtitle}</span>
                    {question && (
                      <span className="learn-rec-meta">{learnCheckQuestionMeta(rec.questionIndex + 1, question.prompt)}</span>
                    )}
                  </span>
                  <IconChevron size={14} className="learn-rec-chevron" />
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="learn-result-actions">
        <button type="button" className="btn btn-primary" onClick={() => onOpenLesson(firstLesson.id)}>
          {learnCheckReadFirst(firstLesson.title)}
        </button>
        <button type="button" className="btn btn-line" onClick={restart}>
          {COPY.learnCheckAgain}
        </button>
        <button type="button" className="btn-text" onClick={onBack}>
          {COPY.learnCheckBackMap}
        </button>
      </div>
    </div>
  );
}
