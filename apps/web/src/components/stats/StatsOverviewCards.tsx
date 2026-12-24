/** 记录统计 · 总账纸：6 项核心指标收进同一张纸面，以发丝线分格，支持下钻跳转。 */
export interface StatsOverviewCard {
  label: string;
  value: number;
  unit: string;
  hint: string;
  /** 可选下钻动作：有点击能力的指标渲染为按钮，其余保持静态格 */
  onSelect?: () => void;
}

export function StatsOverviewCards({ cards }: { cards: StatsOverviewCard[] }) {
  return (
    <div className="stats-overview">
      {cards.map((item) => {
        const inner = (
          <>
            <div className="stats-card-label">{item.label}</div>
            <div className="stat-value">
              {item.value.toLocaleString('zh-CN')}
              <span className="stat-unit">{item.unit}</span>
            </div>
            <div className="stats-card-hint tabular" title={item.hint}>{item.hint}</div>
          </>
        );
        if (item.onSelect) {
          return (
            <button key={item.label} type="button" className="stat-card is-action" onClick={item.onSelect}>
              {inner}
            </button>
          );
        }
        return (
          <div key={item.label} className="stat-card">
            {inner}
          </div>
        );
      })}
    </div>
  );
}
