/** 认知地图 · 高地一览（总览态通栏索引）：全部高地排成多列，点一行进入详情 */
import { COPY } from '../../design/copy.ts';
import { mapRegionLine, mapRegionRiseLabel } from '../../design/mapCopy.ts';
import type { MapRegion } from '../../domain/map/cognitiveMap.ts';

interface Props {
  regions: readonly MapRegion[];
  names: ReadonlyMap<string, string>;
  onPick: (id: string, key: string) => void;
}

export function MapRegionList({ regions, names, onPick }: Props) {
  return (
    <section className="panel map-index" aria-label={COPY.mapRegionListLabel}>
      <h3 className="map-block-title">{COPY.mapRegionListTitle}</h3>
      <ul className="map-region-list">
        {regions.map((region) => {
          const pct = Math.max(4, Math.round(region.share * 100));
          const sharePct = Math.round(region.share * 100);
          const key = `row:${region.id}`;
          return (
            <li key={region.id}>
              <button
                type="button"
                className="map-region-row"
                data-map-trigger={key}
                onClick={() => onPick(region.id, key)}
              >
                <span className="map-region-row-main">
                  <span className="map-region-row-lead">
                    <span className="map-region-row-name">{names.get(region.id) ?? region.name}</span>
                    {region.recentCount > 0 ? (
                      <>
                        <span
                          className="map-region-rise tabular"
                          title={mapRegionRiseLabel(region.recentCount)}
                          aria-hidden="true"
                        >
                          +{region.recentCount}
                        </span>
                        <span className="sr-only">{mapRegionRiseLabel(region.recentCount)}</span>
                      </>
                    ) : (
                      <span className="map-region-fallow" title={COPY.mapRegionFallowHint}>
                        {COPY.mapRegionFallow}
                      </span>
                    )}
                  </span>
                  <span className="map-region-row-meta tabular">{mapRegionLine(region.count, sharePct)}</span>
                </span>
                <span className="map-region-bar" aria-hidden="true">
                  <span className="map-region-bar-fill" style={{ width: `${pct}%` }} />
                </span>
                <span className="sr-only">{COPY.mapRegionOpenDetail}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
