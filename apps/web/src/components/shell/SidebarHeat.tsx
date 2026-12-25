/**
 * 侧栏热力小图与统计数字：12 周热力格子（可键盘移动、点击按日筛选、悬停 tooltip）
 * 与右上角三格数字。日期/热力纯逻辑在 domain/notes/heat.ts。
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { heatCellAria, heatCellTip, heatCellTitle, sideHeatSummary } from '../../design/copy.ts';
import { heatWeeks, type HeatCell } from '../../domain/notes/heat.ts';

const HEAT_WEEKS = 12;
/** 有记录档位相对 --accent 的混色比例（0 档由 .heat-cell 默认底色承担） */
const HEAT_MIX = [0, 34, 54, 76, 100] as const;

export function MiniHeatmap({
  cells,
  activeDate,
  onSelect,
}: {
  cells: HeatCell[];
  activeDate: string | null;
  onSelect: (date: string) => void;
}) {
  const weeks = useMemo(() => heatWeeks(cells, HEAT_WEEKS), [cells]);
  const today = cells[cells.length - 1]?.date ?? '';
  const activeDays = weeks.reduce((n, w) => n + w.days.filter((c) => c && c.count > 0).length, 0);
  const dates = useMemo(
    () => weeks.flatMap((w) => w.days.filter((c): c is HeatCell => c !== null).map((c) => c.date)),
    [weeks],
  );
  const selectableDates = useMemo(
    () => weeks.flatMap((w) => w.days.filter((c): c is HeatCell => c !== null && c.count > 0).map((c) => c.date)),
    [weeks],
  );
  const selectable = useMemo(() => new Set(selectableDates), [selectableDates]);
  const selected = activeDate !== null && selectable.has(activeDate) ? activeDate : null;
  const [roving, setRoving] = useState(today);
  const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null);
  const cellRefs = useRef(new Map<string, HTMLButtonElement>());
  useEffect(() => {
    if (selected !== null) setRoving(selected);
  }, [selected]);
  useEffect(() => {
    if (tip === null) return;
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [tip !== null]);
  const tabStop = selectable.has(roving) ? roving : (selected ?? (selectableDates.at(-1) ?? ''));
  const showTip = (el: HTMLElement, text: string, row: number) => {
    const r = el.getBoundingClientRect();
    const half = 84;
    const x = Math.min(Math.max(r.left + r.width / 2, half + 8), window.innerWidth - half - 8);
    // 顶部两行放在格子下方，避免盖住上方统计数字
    const below = row <= 1;
    setTip({ text, x, y: below ? r.bottom + 8 : r.top - 8, below });
  };
  const onCellKey = (e: ReactKeyboardEvent<HTMLButtonElement>, date: string) => {
    const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' ? -7 : e.key === 'ArrowRight' ? 7 : 0;
    if (step === 0) return;
    // 无记录的格子不可聚焦，沿同方向跳过直到下一个有记录的日期
    let i = dates.indexOf(date) + step;
    while (i >= 0 && i < dates.length && !selectable.has(dates[i]!)) i += step;
    const next = dates[i];
    if (!next) return;
    e.preventDefault();
    setRoving(next);
    setTip(null);
    cellRefs.current.get(next)?.focus();
  };
  return (
    <div role="group" aria-label={sideHeatSummary(activeDays)}>
      <div className={`side-heat${selected !== null ? ' has-selected' : ''}`}>
        {weeks.flatMap((w, wi) =>
          w.days.map((c, di) => {
            if (!c) return <span key={`${wi}-${di}`} className="heat-cell invisible" aria-hidden="true" />;
            if (c.count === 0) {
              return (
                <span
                  key={c.date}
                  className={`heat-cell is-empty${c.date === today ? ' is-today' : ''}`}
                  title={heatCellTitle(c.date, c.count)}
                  aria-label={heatCellAria(c.date, c.count, false, false)}
                  role="img"
                />
              );
            }
            return (
              <button
                key={c.date}
                ref={(el) => {
                  if (el) cellRefs.current.set(c.date, el);
                  else cellRefs.current.delete(c.date);
                }}
                type="button"
                aria-label={heatCellAria(c.date, c.count, c.date === selected)}
                aria-pressed={c.date === selected}
                tabIndex={c.date === tabStop ? 0 : -1}
                className={`heat-cell${c.date === today ? ' is-today' : ''}${c.date === selected ? ' is-selected' : ''}`}
                style={
                  c.level > 0
                    ? { background: `color-mix(in srgb, var(--accent) ${HEAT_MIX[c.level]}%, transparent)` }
                    : undefined
                }
                onClick={() => {
                  setTip(null);
                  onSelect(c.date);
                }}
                onKeyDown={(e) => onCellKey(e, c.date)}
                onMouseEnter={(e) => showTip(e.currentTarget, heatCellTip(c.date, c.count, c.date === selected), di)}
                onMouseLeave={() => setTip(null)}
                onFocus={(e) => {
                  if (e.currentTarget.matches(':focus-visible')) {
                    showTip(e.currentTarget, heatCellTip(c.date, c.count, c.date === selected), di);
                  }
                }}
                onBlur={() => setTip(null)}
              />
            );
          }),
        )}
      </div>
      <div className="tabular mt-2 grid grid-cols-12 gap-[3px]" aria-hidden="true">
        {weeks.map((w, i) => (
          <span key={i} className="whitespace-nowrap text-[10px] leading-none tracking-[0.02em] text-[var(--ink-muted-strong)]">
            {w.monthLabel ?? ''}
          </span>
        ))}
      </div>
      {tip &&
        createPortal(
          <div
            className="heat-tip"
            role="tooltip"
            aria-hidden="true"
            style={{ left: tip.x, top: tip.y, transform: tip.below ? 'translate(-50%, 0)' : undefined }}
          >
            {tip.text}
          </div>,
          document.body,
        )}
    </div>
  );
}

export function Stat({ value, label, title }: { value: string; label: string; title?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5" title={title}>
      <span className="tabular truncate font-display text-[27px] leading-none font-semibold tracking-[-0.01em] text-[var(--ink)]">
        {value}
      </span>
      <span className="text-[10px] tracking-[0.16em] text-[var(--ink-muted-strong)]">{label}</span>
    </div>
  );
}
