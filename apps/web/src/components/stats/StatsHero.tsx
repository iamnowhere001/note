/** 记录统计「今日签」：日期眉标 + 写 / 看两面可切换 + 引文式今日一问 + 主行动。 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { COPY, dateWeekday, statsDateLabel, statsDaysHint } from '../../design/copy.ts';
import {
  STATS_COPY,
  hasStatsLook,
  statsDailyQuestion,
  statsHeroNowText,
  statsTodayBody,
  statsTodayHeadline,
  statsTodayLookBody,
  statsTodayLookHeadline,
  type StatsLookSummary,
} from '../../design/statsCopy.ts';
import { dateKey } from '../../domain/notes/view.ts';

type HeroFace = 'write' | 'look';

interface Props {
  streak: number;
  longestStreak: number;
  firstDate: string | null;
  todayNotes: number;
  todayLook: StatsLookSummary;
  now: number;
  onWrite?: () => void;
}

/** 跳回首页后自动把光标送进输入台（首页挂载为异步，做短轮询并在卸载时清理） */
function focusComposerSoon(): void {
  let tries = 0;
  const tick = () => {
    const editor = document.querySelector<HTMLElement>('.composer [contenteditable="true"]');
    if (editor) {
      editor.focus();
      return;
    }
    tries += 1;
    if (tries < 12) window.setTimeout(tick, 60);
  };
  window.setTimeout(tick, 80);
}

export function StatsHero({ streak, firstDate, todayNotes, todayLook, now, onWrite }: Props) {
  const key = dateKey(now);
  const today = statsDateLabel(key, now);
  const [face, setFace] = useState<HeroFace>(() => (todayNotes === 0 && hasStatsLook(todayLook) ? 'look' : 'write'));
  const writeTab = useRef<HTMLButtonElement>(null);
  const lookTab = useRef<HTMLButtonElement>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const switchFace = (next: HeroFace): void => {
    setFace(next);
    (next === 'write' ? writeTab : lookTab).current?.focus();
  };
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    switchFace(face === 'write' ? 'look' : 'write');
  };
  const nowLine = statsHeroNowText(streak);
  const tabCls = (active: boolean): string => `stats-face-tab${active ? ' is-active' : ''}`;

  return (
    <section className="paper-sheet stats-hero" aria-label={COPY.statsKicker}>
      <div className="stats-hero-main">
        <div className="stats-hero-top">
          <span className="stats-hero-date-line">
            <span>{today}</span>
            <span className="stats-hero-dot" aria-hidden="true">
              ·
            </span>
            <span>{dateWeekday(key)}</span>
          </span>
          {firstDate && <span className="stats-hero-since tabular">{statsDaysHint(firstDate, now)}</span>}
        </div>

        <div className="stats-hero-faces" role="tablist" aria-label={STATS_COPY.statsFaceGroupLabel}>
          <button
            ref={writeTab}
            type="button"
            role="tab"
            id="stats-face-tab-write"
            aria-selected={face === 'write'}
            aria-controls="stats-face-panel"
            tabIndex={face === 'write' ? 0 : -1}
            className={tabCls(face === 'write')}
            onClick={() => setFace('write')}
            onKeyDown={onTabKey}
          >
            <span>{STATS_COPY.statsFaceWrite}</span>
            <span className="stats-face-count tabular">{todayNotes.toLocaleString('zh-CN')}</span>
          </button>
          <button
            ref={lookTab}
            type="button"
            role="tab"
            id="stats-face-tab-look"
            aria-selected={face === 'look'}
            aria-controls="stats-face-panel"
            tabIndex={face === 'look' ? 0 : -1}
            className={tabCls(face === 'look')}
            onClick={() => setFace('look')}
            onKeyDown={onTabKey}
          >
            <span>{STATS_COPY.statsFaceLook}</span>
            <span className="stats-face-count tabular">{todayLook.reviewedNotes.toLocaleString('zh-CN')}</span>
          </button>
        </div>

        <div
          key={face}
          id="stats-face-panel"
          className="stats-hero-face"
          role="tabpanel"
          aria-labelledby={`stats-face-tab-${face}`}
        >
          {face === 'write' ? (
            <>
              <h2 className="stats-hero-title">{statsTodayHeadline(todayNotes)}</h2>
              <p className="stats-hero-body">{statsTodayBody(todayNotes)}</p>
            </>
          ) : (
            <>
              <h2 className="stats-hero-title">{statsTodayLookHeadline(todayLook)}</h2>
              <p className="stats-hero-body">{statsTodayLookBody(todayLook)}</p>
            </>
          )}
        </div>

        <div className="stats-hero-prompt">
          <span className="stats-question-kicker">{COPY.statsQuestionKicker}</span>
          <p className="stats-question-text">{statsDailyQuestion(now)}</p>
        </div>
      </div>

      <div className="stats-hero-side">
        {nowLine && <span className="stats-hero-now tabular">{nowLine}</span>}
        {face === 'write' ? (
          onWrite && (
            <button
              type="button"
              className="btn btn-primary stats-write-btn"
              onClick={() => {
                onWrite();
                timers.current.push(window.setTimeout(focusComposerSoon, 0));
              }}
            >
              {COPY.statsTodayAction}
            </button>
          )
        ) : (
          <a className="btn btn-line stats-write-btn" href="#/review">
            {STATS_COPY.statsTodayLookAction}
          </a>
        )}
      </div>
    </section>
  );
}
