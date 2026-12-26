/** 记录统计「今日签」：日期金眉标 + 落笔状态 + 引文式今日一问 + 连续徽章与主行动。 */
import { useEffect, useRef } from 'react';
import { COPY, dateWeekday, statsDateLabel, statsDaysHint } from '../../design/copy.ts';
import { STATS_NAV_COPY } from '../../design/viewLazyCopy.ts';
import { statsDailyQuestion, statsTodayBody, statsTodayHeadline } from '../../design/statsCopy.ts';
import { dateKey } from '../../domain/notes/view.ts';

interface Props {
  streak: number;
  longestStreak: number;
  firstDate: string | null;
  todayNotes: number;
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

export function StatsHero({ streak, longestStreak, firstDate, todayNotes, now, onWrite }: Props) {
  const key = dateKey(now);
  const today = statsDateLabel(key, now);
  const badge =
    streak > 0
      ? `${COPY.statsStreak} ${streak.toLocaleString('zh-CN')} ${STATS_NAV_COPY.unitDayShort}`
      : longestStreak > 1
        ? `${STATS_NAV_COPY.longestChip} ${longestStreak.toLocaleString('zh-CN')} ${STATS_NAV_COPY.unitDayShort}`
        : null;
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  return (
    <section className="paper-sheet stats-hero" aria-label={COPY.statsKicker}>
      <div className="stats-hero-main">
        <div className="stats-hero-top">
          <span className="stats-hero-date-line">
            <span>{today}</span>
            <span className="stats-hero-dot" aria-hidden="true">·</span>
            <span>{dateWeekday(key)}</span>
          </span>
          {firstDate && <span className="stats-hero-since tabular">{statsDaysHint(firstDate, now)}</span>}
        </div>
        <h2 className="stats-hero-title">{statsTodayHeadline(todayNotes)}</h2>
        <p className="stats-hero-body">{statsTodayBody(todayNotes, streak)}</p>
        <div className="stats-hero-prompt">
          <span className="stats-question-kicker">{COPY.statsQuestionKicker}</span>
          <p className="stats-question-text">{statsDailyQuestion(now)}</p>
        </div>
      </div>
      <div className="stats-hero-side">
        {badge && <span className="stats-hero-badge tabular">{badge}</span>}
        {onWrite && (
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
        )}
      </div>
    </section>
  );
}
