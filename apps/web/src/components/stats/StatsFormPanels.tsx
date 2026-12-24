/** 篇幅轮廓 × 标签分布：双栏并置，色带与行内色点统一单调金阶；标签可直接点进话题。 */
import { COPY, statsLengthMeta, statsLengthSummaryText } from '../../design/copy.ts';
import { STATS_NAV_COPY } from '../../design/viewLazyCopy.ts';
import type { LengthBucketKey } from '../../domain/notes/stats.ts';

const LEN_LABEL: Record<LengthBucketKey, string> = {
  le50: COPY.statsLenLe50,
  le150: COPY.statsLenLe150,
  le300: COPY.statsLenLe300,
  le600: COPY.statsLenLe600,
  gt600: COPY.statsLenGt600,
};

/** 与 CSS .seg-* 同色阶（按桶顺序单调递增金度） */
const LENGTH_KEYS: LengthBucketKey[] = ['le50', 'le150', 'le300', 'le600', 'gt600'];

interface Props {
  lengths: Array<{ key: LengthBucketKey; count: number }>;
  total: number;
  topTags: Array<{ key: string; name: string; count: number }>;
  allTagTotal: number;
  onTag: (name: string) => void;
}

export function StatsFormPanels({ lengths, total, topTags, allTagTotal, onTag }: Props) {
  const countOf = (key: LengthBucketKey) => lengths.find((l) => l.key === key)?.count ?? 0;
  const maxTagCount = Math.max(1, ...topTags.map((t) => t.count));
  const topLength = lengths.reduce(
    (best, b) => (b.count > best.count ? b : best),
    lengths[0] ?? { key: 'le50' as LengthBucketKey, count: 0 },
  );

  return (
    <div className="stats-duo">
      <section className="panel stats-duo-panel" aria-label={COPY.statsLength}>
        <div className="stats-panel-head">
          <h2 className="stats-section-title">{COPY.statsLength}</h2>
        </div>
        <p className="stats-lead-line tabular">
          {statsLengthSummaryText(LEN_LABEL[topLength.key], topLength.count, total > 0 ? Math.round((topLength.count / total) * 100) : 0)}
        </p>
        <div className="stats-spectrum" aria-hidden="true">
          {LENGTH_KEYS.map((key) => (
            <span key={key} className={`stats-spectrum-seg seg-${key}`} />
          ))}
        </div>
        <ul className="stats-length-list">
          {LENGTH_KEYS.map((key) => {
            const count = countOf(key);
            return (
              <li key={key} className="stats-length-row">
                <span className="stats-length-name">
                  <span className={`stats-length-swatch seg-${key}`} aria-hidden="true" />
                  {LEN_LABEL[key]}
                </span>
                <span className="bar-track">
                  <span
                    className={`bar-fill seg-${key}`}
                    style={{ width: `${total > 0 && count > 0 ? Math.max(3, (count / total) * 100) : 0}%` }}
                  />
                </span>
                <span className="tag-stat-meta tabular">{statsLengthMeta(count, total)}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="panel stats-duo-panel" aria-label={COPY.statsTags}>
        <div className="stats-panel-head">
          <h2 className="stats-section-title">{COPY.statsTags}</h2>
        </div>
        <p className="stats-lead-line">{STATS_NAV_COPY.tagPanelSub}</p>
        {topTags.length === 0 ? (
          <p className="stats-tags-empty">{COPY.statsNoTags}</p>
        ) : (
          <ul className="stats-tag-list">
            {topTags.map((t, i) => (
              <li key={t.key}>
                <button type="button" onClick={() => onTag(t.name)} className="tag-stat-row">
                  <span className="tag-stat-rank tabular" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <span className="tag-stat-name">#{t.name}</span>
                  <span className="bar-track">
                    <span className="bar-fill" style={{ width: `${Math.max(4, (t.count / maxTagCount) * 100)}%` }} />
                  </span>
                  <span className="tag-stat-meta tabular">{statsLengthMeta(t.count, allTagTotal)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
