/** 统计页年度热力（365 天）：周列布局、月份刻度、点按日期筛选与方向键漫游。 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { heatCellAria, heatCellTitle } from '../../design/copy.ts';
import { monthLabel } from '../../design/viewLazyCopy.ts';
import type { HeatCell } from '../../domain/notes/heat.ts';

/** 档位相对 --accent 的混色比例（0 档为淡纸底线） */
const HEAT_MIX = [0, 24, 44, 68, 100] as const;

interface HeatWeekCol {
  days: Array<HeatCell | null>;
  month: string | null;
}

export function heatTone(level: number): string {
  return level === 0
    ? 'color-mix(in srgb, var(--line) 62%, transparent)'
    : `color-mix(in srgb, var(--accent) ${HEAT_MIX[level] ?? 100}%, transparent)`;
}

/** 按周分列（列 = 周，行 = 周一…周日）；只在含 1 日的列标月份，避免首尾两个刻度挤在一起 */
function buildWeeks(cells: HeatCell[]): HeatWeekCol[] {
  if (cells.length === 0) return [];
  const weeks: HeatWeekCol[] = [];
  const firstDow = (new Date(`${cells[0]!.date}T00:00:00`).getDay() + 6) % 7;
  let days: Array<HeatCell | null> = Array.from({ length: firstDow }, () => null);
  let month: string | null = null;
  for (const cell of cells) {
    days.push(cell);
    if (cell.date.slice(8, 10) === '01') month = monthLabel(Number(cell.date.slice(5, 7)));
    if (days.length === 7) {
      weeks.push({ days, month });
      days = [];
      month = null;
    }
  }
  if (days.length > 0) {
    while (days.length < 7) days.push(null);
    weeks.push({ days, month });
  }
  return weeks;
}

export function StatsHeatmap({ cells, onDate }: { cells: HeatCell[]; onDate?: (date: string) => void }) {
  const weeks = useMemo(() => buildWeeks(cells), [cells]);
  const today = cells[cells.length - 1]?.date ?? '';
  const dates = useMemo(
    () => weeks.flatMap((w) => w.days.filter((c): c is HeatCell => c !== null).map((c) => c.date)),
    [weeks],
  );
  const selectableDates = useMemo(
    () => weeks.flatMap((w) => w.days.filter((c): c is HeatCell => c !== null && c.count > 0).map((c) => c.date)),
    [weeks],
  );
  const selectable = useMemo(() => new Set(selectableDates), [selectableDates]);
  const fallback = selectableDates.at(-1) ?? '';
  const [roving, setRoving] = useState(today);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  useEffect(() => {
    if (!selectable.has(roving)) setRoving(fallback);
  }, [selectable, roving, fallback]);
  const tabStop = selectable.has(roving) ? roving : fallback;
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, date: string) => {
    const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' ? -7 : e.key === 'ArrowRight' ? 7 : 0;
    if (step === 0) return;
    // 无记录的格子不可聚焦，沿同方向跳过直到下一个有记录的日期
    let i = dates.indexOf(date) + step;
    while (i >= 0 && i < dates.length && !selectable.has(dates[i]!)) i += step;
    const next = dates[i];
    if (!next) return;
    e.preventDefault();
    setRoving(next);
    refs.current.get(next)?.focus();
  };
  return (
    <div className="heat-scroll overflow-x-auto pb-1">
      <div className="heat-map">
        {weeks.map((week, wi) => (
          <div key={wi} className="heat-week">
            <span className="heat-month">{week.month ?? ''}</span>
            {week.days.map((cell, di) =>
              cell === null ? (
                <span key={di} className="heat-box" style={{ background: 'transparent' }} aria-hidden="true" />
              ) : cell.count === 0 ? (
                <span
                  key={cell.date}
                  className="heat-box"
                  style={{ background: heatTone(cell.level) }}
                  title={heatCellTitle(cell.date, cell.count)}
                  aria-label={heatCellAria(cell.date, cell.count, false, false)}
                  role="img"
                />
              ) : (
                <button
                  key={cell.date}
                  ref={(el) => {
                    if (el) refs.current.set(cell.date, el);
                    else refs.current.delete(cell.date);
                  }}
                  type="button"
                  className={`heat-box stats-heat-btn${cell.date === today ? ' is-today' : ''}`}
                  style={{ background: heatTone(cell.level) }}
                  tabIndex={cell.date === tabStop ? 0 : -1}
                  title={heatCellTitle(cell.date, cell.count)}
                  aria-label={heatCellAria(cell.date, cell.count, false)}
                  onClick={() => onDate?.(cell.date)}
                  onKeyDown={(e) => onKey(e, cell.date)}
                />
              ),
            )}
          </div>
        ))}
      </div>
    </div>
  );
}