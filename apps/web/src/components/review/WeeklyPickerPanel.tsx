import type { ComponentProps, RefObject } from 'react';
import { COPY, weeklyPickerMeta, weeklyRelativeLabel } from '../../design/copy.ts';
import { formatWeekLabel, weeksAgoFromCurrent, type WeekOption } from '../../domain/review/weekly.ts';

interface Props {
  open: boolean;
  menuRef: RefObject<HTMLDivElement | null>;
  options: WeekOption[];
  activeKey: string;
  now: number;
  maxCount: number;
  onKeyDown: ComponentProps<'div'>['onKeyDown'];
  onPick: (key: string) => void;
  onClose: (restoreFocus: boolean) => void;
}

/** 每周回顾的周选择面板（M62-02 从 WeeklyView 拆出，保持视图瘦身） */
export function WeeklyPickerPanel({ open, menuRef, options, activeKey, now, maxCount, onKeyDown, onPick, onClose }: Props) {
  if (!open) return null;
  return (
      <section id="weekly-picker-panel" className="weekly-picker pop-in" aria-label={COPY.weeklyPicker}>
        <div className="weekly-picker-head">
          <h2 className="weekly-picker-title">{COPY.weeklyPicker}</h2>
          <p className="weekly-picker-hint">{COPY.weeklyPickerHint}</p>
        </div>
        <div
          ref={menuRef}
          role="menu"
          aria-label={COPY.weeklyPicker}
          className="weekly-picker-list"
          onKeyDown={onKeyDown}
        >
          {options.map((opt) => {
            const rel = weeklyRelativeLabel(weeksAgoFromCurrent(opt.key, now));
            const selected = opt.key === activeKey;
            const width = opt.noteCount > 0 ? Math.max(8, Math.round((opt.noteCount / maxCount) * 100)) : 0;
            return (
              <button
                key={opt.key}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                className={`weekly-picker-item${selected ? ' is-active' : ''}`}
                onClick={() => {
                  onClose(true);
                  onPick(opt.key);
                }}
              >
                <span className="weekly-picker-main">
                  <span className="weekly-picker-range tabular">{formatWeekLabel(opt.range.start)}</span>
                  <span className="weekly-picker-meta tabular">{weeklyPickerMeta(rel, opt.noteCount)}</span>
                </span>
                <span className="weekly-picker-spark" aria-hidden="true">
                  <span style={{ width: `${width}%` }} />
                </span>
              </button>
            );
          })}
        </div>
      </section>
  );
}
