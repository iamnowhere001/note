import { COPY, dateFilterSummary } from '../design/copy.ts';
import { IconCalendar, IconClose } from './Icon.tsx';

interface Props {
  date: string;
  count: number;
  onClear: () => void;
}

/** 主列顶部的日期筛选条：日期 + 星期 + 张数，右侧提供清除入口（顶栏主页图标同样可清除） */
export function DateFilterBar({ date, count, onClear }: Props) {
  return (
    <div className="date-filter" role="region" aria-label={COPY.dateFilterLabel}>
      <span className="date-filter-icon" aria-hidden="true">
        <IconCalendar size={15} />
      </span>
      <span className="date-filter-text tabular">{dateFilterSummary(date, count)}</span>
      <button type="button" className="date-filter-clear" onClick={onClear}>
        <IconClose size={12} />
        {COPY.dateFilterClear}
      </button>
    </div>
  );
}