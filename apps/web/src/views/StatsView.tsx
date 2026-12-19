import { useMemo } from 'react';
import { COPY } from '../copy.ts';
import { computeStats, heatmap, monthly, tagCounts, type NoteView } from '../view.ts';

const HEAT_ALPHA = [0, 0.22, 0.45, 0.7, 1] as const;

export function StatsView({ notes, now, onTag }: { notes: NoteView[]; now: number; onTag: (name: string) => void }) {
  const stats = useMemo(() => computeStats(notes), [notes]);
  const cells = useMemo(() => heatmap(notes, now, 365), [notes, now]);
  const months = useMemo(() => monthly(notes, now, 12), [notes, now]);
  const tags = useMemo(() => tagCounts(notes), [notes]);
  const maxMonth = Math.max(1, ...months.map((m) => m.count));
  const topTags = tags.slice(0, 8);
  const tagTotal = topTags.reduce((s, t) => s + t.count, 0) || 1;

  // 热力图按周分列（列 = 周，行 = 周一…周日）
  const weeks: Array<Array<{ date: string; count: number; level: number } | null>> = [];
  if (cells.length > 0) {
    const firstDow = (new Date(`${cells[0]!.date}T00:00:00`).getDay() + 6) % 7;
    let col: Array<{ date: string; count: number; level: number } | null> = Array.from({ length: firstDow }, () => null);
    for (const c of cells) {
      col.push(c);
      if (col.length === 7) {
        weeks.push(col);
        col = [];
      }
    }
    if (col.length > 0) {
      while (col.length < 7) col.push(null);
      weeks.push(col);
    }
  }

  return (
    <div className="pb-10">
      <h1 className="pt-6 pb-4 text-[20px] font-semibold text-[var(--ink)]">{COPY.navStats}</h1>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: COPY.statsNotes, value: stats.total, unit: '张' },
          { label: COPY.statsChars, value: stats.chars, unit: '字' },
          { label: COPY.statsDays, value: stats.days, unit: '天' },
        ].map((item) => (
          <div key={item.label} className="rounded-[14px] border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
            <div className="text-[12px] text-[var(--ink-muted)]">{item.label}</div>
            <div className="tabular mt-1 text-[24px] font-semibold leading-tight text-[var(--ink)]">
              {item.value.toLocaleString('zh-CN')}
              <span className="ml-1 text-[12px] font-normal text-[var(--ink-muted)]">{item.unit}</span>
            </div>
          </div>
        ))}
      </div>

      <section className="mt-8" aria-label={COPY.statsHeatmap}>
        <h2 className="mb-2 text-[14px] font-medium text-[var(--ink)]">{COPY.statsHeatmap}</h2>
        <div className="overflow-x-auto pb-1">
          <div className="flex gap-[3px]">
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-[3px]">
                {week.map((cell, di) =>
                  cell === null ? (
                    <span key={di} className="h-[11px] w-[11px]" />
                  ) : (
                    <span
                      key={cell.date}
                      title={`${cell.date}：${cell.count} 张`}
                      className="h-[11px] w-[11px] rounded-[2px]"
                      style={{
                        background: cell.level === 0 ? 'var(--line)' : 'var(--accent)',
                        opacity: cell.level === 0 ? 1 : HEAT_ALPHA[cell.level],
                      }}
                    />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-1 flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
          <span>少</span>
          {HEAT_ALPHA.map((a, i) => (
            <span
              key={i}
              className="inline-block h-[9px] w-[9px] rounded-[2px]"
              style={{ background: i === 0 ? 'var(--line)' : 'var(--accent)', opacity: i === 0 ? 1 : a }}
            />
          ))}
          <span>多</span>
        </div>
      </section>

      <section className="mt-8" aria-label={COPY.statsMonthly}>
        <h2 className="mb-3 text-[14px] font-medium text-[var(--ink)]">{COPY.statsMonthly}</h2>
        <div className="flex h-[140px] items-end gap-2">
          {months.map((m) => (
            <div key={m.key} className="flex flex-1 flex-col items-center justify-end gap-1">
              <span className="tabular text-[11px] text-[var(--ink-muted)]">{m.count > 0 ? m.count : ''}</span>
              <span
                className="w-full max-w-[36px] rounded-t-[4px] bg-[var(--accent)]"
                style={{ height: `${Math.max(2, (m.count / maxMonth) * 100)}%`, opacity: m.count === 0 ? 0.15 : 0.85 }}
                title={`${m.key}：${m.count} 张`}
              />
              <span className="tabular text-[11px] text-[var(--ink-muted)]">{m.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8" aria-label={COPY.statsTags}>
        <h2 className="mb-3 text-[14px] font-medium text-[var(--ink)]">{COPY.statsTags}</h2>
        {topTags.length === 0 ? (
          <p className="text-[13px] text-[var(--ink-muted)]">还没有标签。在正文里写 #标签 即可。</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {topTags.map((t) => (
              <li key={t.key}>
                <button
                  type="button"
                  onClick={() => onTag(t.name)}
                  className="flex w-full items-center gap-3 rounded-[8px] px-1 py-1 text-left hover:bg-[var(--accent-soft)]/60"
                >
                  <span className="w-[140px] shrink-0 truncate text-[14px] text-[var(--accent)]">#{t.name}</span>
                  <span className="h-[8px] flex-1 overflow-hidden rounded-full bg-[var(--line)]">
                    <span
                      className="block h-full rounded-full bg-[var(--accent)]"
                      style={{ width: `${Math.max(4, (t.count / tagTotal) * 100)}%` }}
                    />
                  </span>
                  <span className="tabular w-[64px] shrink-0 text-right text-[12px] text-[var(--ink-muted)]">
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
