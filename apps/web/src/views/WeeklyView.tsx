import { useMemo } from 'react';
import { COPY, WEEKDAY_SHORT, weeklyDayCount, weeklyHeatSummary, weeklyPicksHint, weeklySubtitle } from '../design/copy.ts';
import { MemoCard } from '../components/MemoCard.tsx';
import { buildWeeklyReview, formatWeekLabel } from '../domain/review/weekly.ts';
import { dateKey, type NoteView } from '../domain/notes/view.ts';
import type { NoteActions } from '../types.ts';
import '../styles/views.css';

interface Props extends NoteActions {
  notes: NoteView[];
  now: number;
  userKey: string;
  onLocate: (id: string) => void;
}

/** 档位相对 --accent 的混色比例（0 档为淡纸底线） */
const HEAT_MIX = [0, 24, 44, 68, 100] as const;
const SECTION_HEAD = 'mb-5 flex items-center gap-2 font-display text-[14px] font-semibold tracking-[0.1em] text-[var(--ink)]';

function heatTone(level: number): string {
  return level === 0 ? 'var(--line)' : `color-mix(in srgb, var(--accent) ${HEAT_MIX[level] ?? 100}%, transparent)`;
}

/** 每周回顾（M6-05）：确定性周报页，本周卡片数 / 活跃标签 / 热力片段 / 重读三张 */
export function WeeklyView({ notes, now, userKey, onLocate, onTag, ...actions }: Props) {
  const review = useMemo(() => buildWeeklyReview(notes, now, userKey), [notes, now, userKey]);
  const today = dateKey(now);
  const stats = [
    { label: COPY.weeklyStatNotes, value: review.noteCount, unit: COPY.unitNotes },
    { label: COPY.weeklyStatDays, value: review.activeDays, unit: COPY.unitDays },
    { label: COPY.weeklyStatTags, value: review.tags.length, unit: COPY.unitTags },
  ];

  return (
    <div className="pb-12">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{COPY.weeklyTitle}</h1>
          <p className="page-sub tabular">{weeklySubtitle(formatWeekLabel(review.range.start))}</p>
        </div>
      </div>

      {review.noteCount === 0 ? (
        <p className="empty-state">{COPY.weeklyEmpty}</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            {stats.map((item) => (
              <div key={item.label} className="stat-card">
                <div className="eyebrow !tracking-[0.14em]">{item.label}</div>
                <div className="stat-value">
                  {item.value}
                  <span className="ml-1.5 font-sans text-[11.5px] font-normal tracking-[0.08em] text-[var(--ink-muted)]">
                    {item.unit}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <section className="panel panel-pad mt-4" aria-label={COPY.weeklyHeatTitle}>
            <h2 className={SECTION_HEAD}>{COPY.weeklyHeatTitle}</h2>
            <div className="weekly-heat" role="list" aria-label={weeklyHeatSummary(review.activeDays)}>
              {review.days.map((cell, i) => (
                <div
                  key={cell.date}
                  role="listitem"
                  title={`${cell.date} · ${cell.count > 0 ? weeklyDayCount(cell.count) : COPY.weeklyDayNone}`}
                  className={`weekly-day${cell.date === today ? ' is-today' : ''}`}
                >
                  <span className="weekly-day-name" aria-hidden="true">
                    {WEEKDAY_SHORT[i]}
                  </span>
                  <span className="weekly-day-cell" style={{ background: heatTone(cell.level) }} aria-hidden="true" />
                  <span className="weekly-day-count tabular">{cell.count > 0 ? cell.count : ''}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel panel-pad mt-4" aria-label={COPY.weeklyTagsTitle}>
            <h2 className={SECTION_HEAD}>{COPY.weeklyTagsTitle}</h2>
            {review.tags.length === 0 ? (
              <p className="text-[13px] text-[var(--ink-muted)]">{COPY.weeklyTagsEmpty}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {review.tags.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => onTag(t.name)}
                    title={`#${t.name}`}
                    className="tag-chip"
                  >
                    <span className="text-[var(--accent)] opacity-80">#</span>
                    {t.name}
                    <span className="tabular text-[11px] text-[var(--ink-muted)]">{t.count}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="mt-7" aria-label={COPY.weeklyPicksTitle}>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 className="font-display text-[14px] font-semibold tracking-[0.1em] text-[var(--ink)]">
                {COPY.weeklyPicksTitle}
              </h2>
              <p className="text-[12px] tracking-[0.02em] text-[var(--ink-muted)]">{weeklyPicksHint(review.noteCount)}</p>
            </div>
            <ul className="memo-list animate-in">
              {review.picks.map((n) => (
                <MemoCard key={n.id} note={n} now={now} onLocate={onLocate} onTag={onTag} {...actions} />
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
