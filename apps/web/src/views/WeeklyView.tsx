import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  COPY,
  WEEKDAY_SHORT,
  dateWeekday,
  tagLinkTitle,
  weeklyAllHint,
  weeklyAllTab,
  weeklyCharsHint,
  weeklyDayFutureLabel,
  weeklyDayAction,
  weeklyDayLabel,
  weeklyHeatSummary,
  weeklyNotesHint,
  weeklyPeakDayHint,
  weeklyPickerLabel,
  weeklyPickerMeta,
  weeklyPicksHint,
  weeklyRelativeLabel,
  weeklySubtitle,
  weeklyTagsMeta,
  weeklyTopTagHint,
} from '../design/copy.ts';
import { MemoCard } from '../components/MemoCard.tsx';
import {
  WEEKLY_PICK_COUNT,
  adjacentActiveWeek,
  buildWeeklyReview,
  formatWeekLabel,
  shiftWeekKey,
  weekRange,
  weekRangeByKey,
  weeklyWeekOptions,
  weeksAgoFromCurrent,
} from '../domain/review/weekly.ts';
import { dateKey, type NoteView } from '../domain/notes/view.ts';
import type { NoteActions } from '../types.ts';
import '../styles/views.css';

interface Props extends NoteActions {
  notes: NoteView[];
  now: number;
  userKey: string;
  /** 选中的周（周一键）；null 表示本周 */
  weekKey?: string | null;
  onWeek: (key: string | null) => void;
  onDate?: (date: string) => void;
  onLocate: (id: string) => void;
}

/** 档位相对 --accent 的混色比例（0 档为淡纸底线） */
const HEAT_MIX = [0, 24, 44, 68, 100] as const;
const SECTION_HEAD = 'mb-5 flex items-center gap-2 font-display text-[14px] font-semibold tracking-[0.1em] text-[var(--ink)]';

function heatTone(level: number): string {
  return level === 0 ? 'var(--line)' : `color-mix(in srgb, var(--accent) ${HEAT_MIX[level] ?? 100}%, transparent)`;
}

/** 每周回顾（M6-05 / M22-01）：确定性周报页，可回看任意过往周 */
export function WeeklyView({ notes, now, userKey, weekKey = null, onWeek, onDate, onLocate, onTag, ...actions }: Props) {
  const review = useMemo(() => buildWeeklyReview(notes, now, userKey, weekKey), [notes, now, userKey, weekKey]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tab, setTab] = useState<'picks' | 'all'>('picks');
  const pickerWrap = useRef<HTMLDivElement>(null);
  const pickerBtn = useRef<HTMLButtonElement>(null);
  const pickerMenu = useRef<HTMLDivElement>(null);

  const currentKey = useMemo(() => weekRange(now).key, [now]);
  const options = useMemo(() => weeklyWeekOptions(notes, now), [notes, now]);
  const activeKey = review.range.key;
  const isCurrent = activeKey === currentKey;
  // 通过箭头翻到空周时，把当前周补进选择面板，保证选中项始终可见
  const pickerOptions = useMemo(() => {
    if (options.some((o) => o.key === activeKey)) return options;
    const range = weekRangeByKey(activeKey);
    if (!range) return options;
    return [...options, { key: activeKey, range, noteCount: 0 }].sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
  }, [options, activeKey]);
  const minKey = pickerOptions[pickerOptions.length - 1]?.key ?? currentKey;
  const canPrev = activeKey > minKey;
  const canNext = activeKey < currentKey;
  const weeksAgo = weeksAgoFromCurrent(activeKey, now);
  const relative = weeklyRelativeLabel(weeksAgo);
  const today = dateKey(now);
  const prevActive = adjacentActiveWeek(options, activeKey, -1);
  const nextActive = adjacentActiveWeek(options, activeKey, 1);

  const goWeek = (key: string) => onWeek(key === currentKey ? null : key);

  // 切换周后收起面板、回到「重读三张」并复位滚动
  useEffect(() => {
    setPickerOpen(false);
    setTab('picks');
  }, [activeKey]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onOutside = (e: PointerEvent) => {
      if (!pickerWrap.current?.contains(e.target as Node)) setPickerOpen(false);
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [pickerOpen]);

  // 打开面板时把焦点放到当前选中的周
  useEffect(() => {
    if (!pickerOpen) return;
    const menu = pickerMenu.current;
    const target =
      menu?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
      menu?.querySelector<HTMLButtonElement>('[role="menuitemradio"]');
    target?.focus();
  }, [pickerOpen]);

  const closePicker = (restoreFocus: boolean) => {
    setPickerOpen(false);
    if (restoreFocus) pickerBtn.current?.focus();
  };

  const onPickerKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closePicker(true);
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    const items = [...(pickerMenu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])];
    if (items.length === 0) return;
    e.preventDefault();
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = 0;
    if (e.key === 'ArrowDown') next = idx < 0 ? 0 : (idx + 1) % items.length;
    else if (e.key === 'ArrowUp') next = idx < 0 ? items.length - 1 : (idx - 1 + items.length) % items.length;
    else if (e.key === 'End') next = items.length - 1;
    items[next]?.focus();
  };

  const hasTabs = review.noteCount > WEEKLY_PICK_COUNT;
  const showAll = hasTabs && tab === 'all';
  const shownNotes = showAll ? review.notes : review.picks;
  const stats = [
    {
      label: isCurrent ? COPY.weeklyStatNotes : COPY.weeklyStatNotesPast,
      value: review.noteCount,
      unit: COPY.unitNotes,
      hint: weeklyNotesHint(review.previousNoteCount, isCurrent),
    },
    {
      label: COPY.weeklyStatChars,
      value: review.totalChars.toLocaleString('zh-CN'),
      unit: COPY.unitChars,
      hint: weeklyCharsHint(review.avgChars),
    },
    {
      label: COPY.weeklyStatDays,
      value: review.activeDays,
      unit: COPY.unitDays,
      hint: review.peakDay ? weeklyPeakDayHint(dateWeekday(review.peakDay.date), review.peakDay.count) : COPY.weeklyDayNone,
    },
    {
      label: COPY.weeklyStatTags,
      value: review.tagTotal,
      unit: COPY.unitTags,
      hint: review.tags[0] ? weeklyTopTagHint(review.tags[0].name) : COPY.weeklyTagsEmpty,
    },
  ];

  return (
    <div className="pb-12">
      <div ref={pickerWrap}>
        <div className="page-head">
          <div className="page-head-main">
            <h1 className="page-title">{COPY.weeklyTitle}</h1>
            <p className="page-sub tabular">{weeklySubtitle(formatWeekLabel(review.range.start), relative)}</p>
          </div>
          <div className="page-head-actions weekly-nav" role="group" aria-label={COPY.weeklyNavLabel}>
            <button
              type="button"
              className="icon-btn weekly-nav-btn"
              aria-label={COPY.weeklyPrev}
              disabled={!canPrev}
              onClick={() => goWeek(shiftWeekKey(activeKey, -1))}
            >
              ‹
            </button>
            <button
              ref={pickerBtn}
              type="button"
              className="weekly-week-btn"
              aria-haspopup="true"
              aria-expanded={pickerOpen}
              aria-controls="weekly-picker-panel"
              aria-label={weeklyPickerLabel(relative)}
              title={weeklyPickerLabel(relative)}
              onClick={() => setPickerOpen((v) => !v)}
            >
              <span>{relative}</span>
              <span className="weekly-week-caret" aria-hidden="true">
                ▾
              </span>
            </button>
            <button
              type="button"
              className="icon-btn weekly-nav-btn"
              aria-label={COPY.weeklyNext}
              disabled={!canNext}
              onClick={() => goWeek(shiftWeekKey(activeKey, 1))}
            >
              ›
            </button>
            {!isCurrent && (
              <button type="button" className="btn btn-text btn-sm weekly-back-current" onClick={() => onWeek(null)}>
                {COPY.weeklyBackCurrent}
              </button>
            )}
          </div>
        </div>

        {pickerOpen && (
          <section
            id="weekly-picker-panel"
            className="panel panel-pad weekly-picker animate-in"
            aria-label={COPY.weeklyPicker}
          >
            <div className="weekly-panel-head !mb-3">
              <h2 className={`${SECTION_HEAD} !mb-0`}>{COPY.weeklyPicker}</h2>
              <p className="weekly-panel-meta">{COPY.weeklyPickerHint}</p>
            </div>
            <div
              ref={pickerMenu}
              role="menu"
              aria-label={COPY.weeklyPicker}
              className="weekly-picker-list"
              onKeyDown={onPickerKeyDown}
            >
              {pickerOptions.map((opt) => {
                const rel = weeklyRelativeLabel(weeksAgoFromCurrent(opt.key, now));
                const selected = opt.key === activeKey;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    className={`weekly-picker-item${selected ? ' is-active' : ''}`}
                    onClick={() => {
                      closePicker(true);
                      goWeek(opt.key);
                    }}
                  >
                    <span className="weekly-picker-range tabular">{formatWeekLabel(opt.range.start)}</span>
                    <span className="weekly-picker-meta tabular">{weeklyPickerMeta(rel, opt.noteCount)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {review.noteCount === 0 ? (
        <div className="weekly-empty">
          <p className="empty-state">{isCurrent ? COPY.weeklyEmpty : COPY.weeklyWeekEmpty}</p>
          {(prevActive !== null || nextActive !== null || !isCurrent) && (
            <div className="weekly-empty-actions">
              {prevActive !== null && (
                <button type="button" className="btn btn-line btn-sm" onClick={() => goWeek(prevActive)}>
                  {COPY.weeklyEmptyPrev}
                </button>
              )}
              {nextActive !== null && (
                <button type="button" className="btn btn-line btn-sm" onClick={() => goWeek(nextActive)}>
                  {COPY.weeklyEmptyNext}
                </button>
              )}
              {!isCurrent && (
                <button type="button" className="btn btn-text btn-sm" onClick={() => onWeek(null)}>
                  {COPY.weeklyBackCurrent}
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-3 max-sm:grid-cols-2">
            {stats.map((item) => (
              <div key={item.label} className="stat-card weekly-stat-card">
                <div className="eyebrow !tracking-[0.14em]">{item.label}</div>
                <div className="stat-value">
                  {item.value}
                  <span className="ml-1.5 font-sans text-[11.5px] font-normal tracking-[0.08em] text-[var(--ink-muted)]">
                    {item.unit}
                  </span>
                </div>
                <div className="weekly-card-hint tabular" title={item.hint}>
                  {item.hint}
                </div>
              </div>
            ))}
          </div>

          <section className="panel panel-pad mt-4" aria-label={COPY.weeklyHeatTitle}>
            <div className="weekly-panel-head">
              <h2 className={`${SECTION_HEAD} !mb-0`}>{COPY.weeklyHeatTitle}</h2>
              <p className="weekly-panel-meta">{COPY.weeklyHeatHint}</p>
            </div>
            <div className="weekly-heat" role="group" aria-label={weeklyHeatSummary(review.activeDays)}>
              {review.days.map((cell, i) => {
                const weekday = `周${WEEKDAY_SHORT[i]}`;
                const future = cell.date > today;
                const isToday = cell.date === today;
                const label = future
                  ? weeklyDayFutureLabel(cell.date, weekday)
                  : weeklyDayLabel(cell.date, weekday, cell.count);
                return (
                  <button
                    key={cell.date}
                    type="button"
                    className={`weekly-day${isToday ? ' is-today' : ''}${future ? ' is-future' : ''}`}
                    disabled={future || onDate === undefined}
                    onClick={() => onDate?.(cell.date)}
                    title={label}
                  >
                    <span className="weekly-day-name">{WEEKDAY_SHORT[i]}</span>
                    <span
                      className="weekly-day-cell"
                      style={future ? undefined : { background: heatTone(cell.level) }}
                      aria-hidden="true"
                    />
                    <span className="weekly-day-count tabular">{cell.count > 0 ? cell.count : ''}</span>
                    <span className="sr-only">{future ? label : weeklyDayAction(cell.date, weekday)}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel panel-pad mt-4" aria-label={COPY.weeklyTagsTitle}>
            <div className="weekly-panel-head">
              <h2 className={`${SECTION_HEAD} !mb-0`}>{COPY.weeklyTagsTitle}</h2>
              {review.tagTotal > 0 && (
                <p className="weekly-panel-meta tabular">{weeklyTagsMeta(review.tagTotal, review.tags.length)}</p>
              )}
            </div>
            {review.tags.length === 0 ? (
              <p className="text-[13px] text-[var(--ink-muted)]">{COPY.weeklyTagsEmpty}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {review.tags.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => onTag(t.name)}
                    title={tagLinkTitle(t.name)}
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

          <section className="mt-7" aria-label={showAll ? COPY.weeklyAllTitle : COPY.weeklyPicksTitle}>
            <div className="weekly-review-head">
              <div className="weekly-review-lead">
                {hasTabs ? (
                  <>
                    <h2 className="sr-only">{COPY.weeklyReviewLabel}</h2>
                    <div className="seg weekly-tabs" role="group" aria-label={COPY.weeklyReviewLabel}>
                      <button
                        type="button"
                        className="seg-btn"
                        aria-pressed={!showAll}
                        onClick={() => setTab('picks')}
                      >
                        {COPY.weeklyPicksTitle}
                      </button>
                      <button
                        type="button"
                        className="seg-btn"
                        aria-pressed={showAll}
                        onClick={() => setTab('all')}
                      >
                        {weeklyAllTab(review.noteCount)}
                      </button>
                    </div>
                  </>
                ) : (
                  <h2 className="weekly-review-title">{COPY.weeklyPicksTitle}</h2>
                )}
              </div>
              <p className="weekly-review-hint tabular">
                {showAll ? weeklyAllHint(review.noteCount) : weeklyPicksHint(review.noteCount)}
              </p>
            </div>
            <ul key={`${activeKey}:${showAll ? 'all' : 'picks'}`} className="memo-list animate-in">
              {shownNotes.map((n) => (
                <MemoCard key={n.id} note={n} now={now} onLocate={onLocate} onTag={onTag} {...actions} />
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}