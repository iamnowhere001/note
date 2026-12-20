import { useMemo } from 'react';
import { COPY } from '../design/copy.ts';
import { computeStats, monthly, tagCounts, type NoteView } from '../domain/notes/view.ts';
import { heatmap, type HeatCell } from '../domain/notes/heat.ts';

/** 档位相对 --accent 的混色比例（0 档为淡纸底线） */
const HEAT_MIX = [0, 24, 44, 68, 100] as const;
const SECTION_HEAD = 'mb-5 flex items-center gap-2 font-display text-[14px] font-semibold tracking-[0.1em] text-[var(--ink)]';

interface HeatWeekCol {
  days: Array<HeatCell | null>;
  month: string | null;
}

function heatTone(level: number): string {
  return level === 0 ? 'color-mix(in srgb, var(--line) 62%, transparent)' : `color-mix(in srgb, var(--accent) ${HEAT_MIX[level] ?? 100}%, transparent)`;
}

export function StatsView({ notes, now, onTag }: { notes: NoteView[]; now: number; onTag: (name: string) => void }) {
  const stats = useMemo(() => computeStats(notes), [notes]);
  const cells = useMemo(() => heatmap(notes, now, 365), [notes, now]);
  const months = useMemo(() => monthly(notes, now, 12), [notes, now]);
  const tags = useMemo(() => tagCounts(notes), [notes]);
  const maxMonth = Math.max(1, ...months.map((m) => m.count));
  const topTags = tags.slice(0, 8);
  const tagTotal = topTags.reduce((s, t) => s + t.count, 0) || 1;
  const today = cells[cells.length - 1]?.date ?? '';

  // 热力图按周分列（列 = 周，行 = 周一…周日），列顶标注该周出现的月份
  const weeks: HeatWeekCol[] = [];
  if (cells.length > 0) {
    const firstDow = (new Date(`${cells[0]!.date}T00:00:00`).getDay() + 6) % 7;
    let col: Array<HeatCell | null> = Array.from({ length: firstDow }, () => null);
    let month: string | null = null;
    for (const c of cells) {
      col.push(c);
      if (Number(c.date.slice(8, 10)) === 1) month = `${Number(c.date.slice(5, 7))}月`;
      if (col.length === 7) {
        weeks.push({ days: col, month });
        col = [];
        month = null;
      }
    }
    if (col.length > 0) {
      while (col.length < 7) col.push(null);
      weeks.push({ days: col, month });
    }
    // 首列没有 1 日时用起始月份补一个刻度
    if (weeks[0] && !weeks[0].month) weeks[0].month = `${Number(cells[0]!.date.slice(5, 7))}月`;
  }

  return (
    <div className="pb-12">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{COPY.navStats}</h1>
          <p className="page-sub">{COPY.statsSub}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: COPY.statsNotes, value: stats.total, unit: '张' },
          { label: COPY.statsChars, value: stats.chars, unit: '字' },
          { label: COPY.statsDays, value: stats.days, unit: '天' },
        ].map((item) => (
          <div key={item.label} className="stat-card">
            <div className="eyebrow !tracking-[0.14em]">{item.label}</div>
            <div className="stat-value">
              {item.value.toLocaleString('zh-CN')}
              <span className="ml-1.5 font-sans text-[11.5px] font-normal tracking-[0.08em] text-[var(--ink-muted)]">
                {item.unit}
              </span>
            </div>
          </div>
        ))}
      </div>

      <section className="panel panel-pad mt-4" aria-label={COPY.statsHeatmap}>
        <h2 className={SECTION_HEAD}>{COPY.statsHeatmap}</h2>
        <div className="heat-scroll overflow-x-auto pb-1">
          <div className="heat-map">
            {weeks.map((week, wi) => (
              <div key={wi} className="heat-week">
                <span className="heat-month">{week.month ?? ''}</span>
                {week.days.map((cell, di) =>
                  cell === null ? (
                    <span key={di} className="heat-box" style={{ background: 'transparent' }} />
                  ) : (
                    <span
                      key={cell.date}
                      title={`${cell.date}：${cell.count} 张`}
                      className={`heat-box${cell.date === today ? ' is-today' : ''}`}
                      style={{ background: heatTone(cell.level) }}
                    />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-3 flex items-center gap-1.5 text-[11px] tracking-[0.06em] text-[var(--ink-muted)]">
          <span>{COPY.heatLow}</span>
          {HEAT_MIX.map((_, i) => (
            <span key={i} className="heat-box" style={{ background: heatTone(i) }} />
          ))}
          <span>{COPY.heatHigh}</span>
        </div>
      </section>

      <section className="panel panel-pad mt-4" aria-label={COPY.statsMonthly}>
        <h2 className={SECTION_HEAD}>{COPY.statsMonthly}</h2>
        <div className="bar-chart">
          {months.map((m) => (
            <div key={m.key} className="bar-col" title={`${m.key}：${m.count} 张`}>
              <span className="bar-count">{m.count > 0 ? m.count : ''}</span>
              <span
                className={`bar${m.count === 0 ? ' is-empty' : ''}`}
                style={{ height: m.count === 0 ? '3px' : `${Math.max(6, (m.count / maxMonth) * 100)}%` }}
              />
              <span className="bar-name">{m.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel panel-pad mt-4" aria-label={COPY.statsTags}>
        <h2 className={SECTION_HEAD}>{COPY.statsTags}</h2>
        {topTags.length === 0 ? (
          <p className="text-[13px] text-[var(--ink-muted)]">{COPY.statsNoTags}</p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {topTags.map((t) => (
              <li key={t.key}>
                <button
                  type="button"
                  onClick={() => onTag(t.name)}
                  className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left transition-colors hover:bg-[var(--accent-wash)]"
                >
                  <span className="w-[140px] shrink-0 truncate text-[13.5px] text-[var(--accent)]">#{t.name}</span>
                  <span className="bar-track">
                    <span className="bar-fill" style={{ width: `${Math.max(4, (t.count / tagTotal) * 100)}%` }} />
                  </span>
                  <span className="tabular w-[84px] shrink-0 text-right text-[11.5px] text-[var(--ink-muted)]">
                    {t.count} 张 · {Math.round((t.count / tagTotal) * 100)}%
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}