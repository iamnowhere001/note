/** 记录统计 · 双列概览指标：把 6 项数字从 StatsView 拆出，保持主视图在行数红线内。 */
export interface StatsOverviewCard {
  label: string;
  value: number;
  unit: string;
  hint: string;
}

export function StatsOverviewCards({ cards }: { cards: StatsOverviewCard[] }) {
  return (
    <div className="stats-overview mt-4 grid grid-cols-2 gap-3">
      {cards.map((item) => (
        <div key={item.label} className="stat-card">
          <div className="eyebrow !tracking-[0.14em]">{item.label}</div>
          <div className="stat-value">
            {item.value.toLocaleString('zh-CN')}
            <span className="ml-1.5 font-sans text-[11.5px] font-normal tracking-[0.08em] text-[var(--ink-muted)]">
              {item.unit}
            </span>
          </div>
          <div className="stats-card-hint tabular">{item.hint}</div>
        </div>
      ))}
    </div>
  );
}
