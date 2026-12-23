/** 认知地图右侧面板（M43-01）：总览态（地形解读 / 数据 / 之最 / 高地一览）与选中态（高地详情 / 线索词 / 相连高地 / 代表卡片 / 出发） */
import type { RefObject } from 'react';
import { COPY } from '../../design/copy.ts';
import { mapNoteDate, mapPeerClueText, mapRegionFacts, mapRegionLine } from '../../design/mapCopy.ts';
import { mapAgeDays, localRegionReading, type MapAiCache, type MapReading } from '../../domain/map/mapInsight.ts';
import {
  regionPeers,
  type CognitiveMap,
  type MapNoteInput,
  type MapRegion,
  type RegionKind,
} from '../../domain/map/cognitiveMap.ts';
import { richToPlain } from '../../domain/rich/richText.ts';
import { walkSnippet } from '../../domain/walk/walk.ts';
import { IconChevron, IconSparkles } from '../Icon.tsx';

interface Props {
  map: CognitiveMap;
  ai: MapAiCache | null;
  names: ReadonlyMap<string, string>;
  reading: MapReading;
  selectedId: string | null;
  now: number;
  notesById: ReadonlyMap<string, MapNoteInput>;
  onSelect: (id: string | null) => void;
  onLocate: (noteId: string) => void;
  onWalk: (noteId: string) => void;
  onTag: (tagName: string) => void;
  /** 大模型增强已开启且配置完整（未开启时不渲染任何大模型入口） */
  llmReady: boolean;
  aiBusy: boolean;
  aiError: string | null;
  onAskLlm: () => void;
  panelRef?: RefObject<HTMLElement | null>;
}

const KICKER: Record<RegionKind, string> = {
  tag: COPY.mapRegionTagKicker,
  cluster: COPY.mapRegionClusterKicker,
  residual: COPY.mapRegionResidualKicker,
};

interface ReadingBlockProps {
  reading: MapReading;
  canAsk: boolean;
  busy: boolean;
  error: string | null;
  onAsk: () => void;
}

function ReadingBlock({ reading, canAsk, busy, error, onAsk }: ReadingBlockProps) {
  const isAi = reading.source === 'llm';
  return (
    <section className="map-reading" aria-label={COPY.mapPanelReadingTitle}>
      <div className="map-reading-head">
        <h2 className="map-section-title">{COPY.mapPanelReadingTitle}</h2>
        <span className={`map-badge${isAi ? ' is-ai' : ''}`} title={isAi ? reading.model : undefined}>
          <IconSparkles size={11} />
          {isAi ? COPY.mapBadgeAi : COPY.mapBadgeLocal}
        </span>
      </div>
      <p className="map-reading-text">{reading.text}</p>
      {canAsk && !isAi ? (
        <button type="button" className="btn btn-text btn-sm map-ai-btn" disabled={busy} onClick={onAsk}>
          {busy ? COPY.llmMapBusy : COPY.llmMapAsk}
        </button>
      ) : null}
      {error ? (
        <p className="map-ai-error" role="status" aria-live="polite">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function OverviewPanel({
  map,
  names,
  reading,
  now,
  onSelect,
  llmReady,
  aiBusy,
  aiError,
  onAskLlm,
}: Pick<Props, 'map' | 'names' | 'reading' | 'now' | 'llmReady' | 'aiBusy' | 'aiError' | 'onAskLlm'> & {
  onSelect: (id: string | null) => void;
}) {
  const nameOf = (region: MapRegion) => names.get(region.id) ?? region.name;
  const byId = new Map(map.regions.map((r) => [r.id, r]));
  const largest = map.highlights.largestId ? byId.get(map.highlights.largestId) : undefined;
  const oldest = map.highlights.oldestId ? byId.get(map.highlights.oldestId) : undefined;
  const recent = map.highlights.recentId ? byId.get(map.highlights.recentId) : undefined;
  const earliestAt = map.regions.reduce((min, r) => Math.min(min, r.oldestAt), Number.POSITIVE_INFINITY);
  const ageDays = Number.isFinite(earliestAt) ? mapAgeDays(earliestAt, now) : 0;
  const highlights: Array<{ key: string; label: string; region: MapRegion }> = [];
  if (largest) highlights.push({ key: 'largest', label: COPY.mapHighlightLargest, region: largest });
  if (oldest) highlights.push({ key: 'oldest', label: COPY.mapHighlightOldest, region: oldest });
  if (recent) highlights.push({ key: 'recent', label: COPY.mapHighlightRecent, region: recent });

  return (
    <div className="map-panel-body">
      <p className="map-panel-kicker">{COPY.mapPanelOverview}</p>
      <ReadingBlock reading={reading} canAsk={llmReady} busy={aiBusy} error={aiError} onAsk={onAskLlm} />

      <dl className="map-stats">
        <div className="map-stat">
          <dt>{COPY.mapStatNotes}</dt>
          <dd>
            <span className="tabular">{map.total}</span>
            <small>{COPY.mapStatNotesUnit}</small>
          </dd>
        </div>
        <div className="map-stat">
          <dt>{COPY.mapStatRegions}</dt>
          <dd>
            <span className="tabular">{map.regions.length}</span>
            <small>{COPY.mapStatRegionsUnit}</small>
          </dd>
        </div>
        <div className="map-stat">
          <dt>{COPY.mapStatEdges}</dt>
          <dd>
            <span className="tabular">{map.edges.length}</span>
            <small>{COPY.mapStatEdgesUnit}</small>
          </dd>
        </div>
        <div className="map-stat">
          <dt>{COPY.mapStatOldest}</dt>
          <dd>
            {ageDays <= 0 ? (
              <span className="map-stat-word">{COPY.mapStatOldestToday}</span>
            ) : (
              <>
                <span className="tabular">{ageDays}</span>
                <small>{COPY.mapStatOldestUnit}</small>
              </>
            )}
          </dd>
        </div>
      </dl>

      {highlights.length > 0 ? (
        <section className="map-block" aria-label={COPY.mapHighlightsTitle}>
          <h3 className="map-block-title">{COPY.mapHighlightsTitle}</h3>
          <div className="map-highlights">
            {highlights.map((item) => (
              <button
                key={item.key}
                type="button"
                className="map-highlight"
                onClick={() => onSelect(item.region.id)}
              >
                <span className="map-highlight-label">{item.label}</span>
                <span className="map-highlight-name">{nameOf(item.region)}</span>
                <span className="map-highlight-meta tabular">
                  {mapRegionLine(item.region.count, Math.round(item.region.share * 100))}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section className="map-block" aria-label={COPY.mapRegionListLabel}>
        <h3 className="map-block-title">{COPY.mapRegionListTitle}</h3>
        <ul className="map-region-list">
          {map.regions.map((region) => {
            const pct = Math.max(4, Math.round(region.share * 100));
            return (
              <li key={region.id}>
                <button type="button" className="map-region-row" onClick={() => onSelect(region.id)}>
                  <span className="map-region-row-main">
                    <span className="map-region-row-name">{nameOf(region)}</span>
                    <span className="map-region-row-meta tabular">
                      {mapRegionLine(region.count, Math.round(region.share * 100))}
                    </span>
                  </span>
                  <span className="map-region-bar" aria-hidden="true">
                    <span className="map-region-bar-fill" style={{ width: `${pct}%` }} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function RegionPanel({
  map,
  names,
  selected,
  now,
  notesById,
  onSelect,
  onLocate,
  onWalk,
  onTag,
}: Props & { selected: MapRegion }) {
  const sharePercent = Math.round(selected.share * 100);
  const ageDays = mapAgeDays(selected.oldestAt, now);
  const reading = localRegionReading(selected, map, now, (r) => names.get(r.id) ?? r.name);
  const peers = regionPeers(map, selected.id);
  const samples = selected.sampleIds.flatMap((id) => {
    const note = notesById.get(id);
    if (!note) return [];
    return [{ id, text: walkSnippet(richToPlain(note.content), 56), date: mapNoteDate(note.createdAt, now) }];
  });

  return (
    <div className="map-panel-body map-detail" aria-label={COPY.mapDetailLabel}>
      <button type="button" className="map-back" onClick={() => onSelect(null)}>
        <IconChevron size={11} className="map-back-icon" />
        {COPY.mapBackOverview}
      </button>

      <p className="map-panel-kicker">{KICKER[selected.kind]}</p>
      <h2 className="map-detail-title">{names.get(selected.id) ?? selected.name}</h2>
      <p className="map-detail-facts tabular">
        {mapRegionFacts(selected.count, sharePercent, ageDays, selected.recentCount)}
      </p>
      <p className="map-detail-reading">{reading}</p>

      {selected.clues.length > 0 ? (
        <ul className="map-clues" aria-label={COPY.mapRegionCluesTitle}>
          {selected.clues.map((clue) => (
            <li key={clue} className="map-clue">
              {clue}
            </li>
          ))}
        </ul>
      ) : null}

      <section className="map-block" aria-label={COPY.mapRegionPeersTitle}>
        <h3 className="map-block-title">{COPY.mapRegionPeersTitle}</h3>
        {peers.length === 0 ? (
          <p className="map-empty-note">{COPY.mapNoPeer}</p>
        ) : (
          <ul className="map-peers">
            {peers.map(({ region, edge }) => {
              const peerName = names.get(region.id) ?? region.name;
              const clue = mapPeerClueText(edge.sharedTags, edge.clues);
              return (
                <li key={region.id}>
                  <button type="button" className="map-peer" onClick={() => onSelect(region.id)}>
                    <span className="map-peer-top">
                      <span className="map-peer-name">{peerName}</span>
                      <span className="map-peer-pct tabular">{edge.percent}%</span>
                    </span>
                    <span className="map-peer-clue">{clue}</span>
                    <span className="map-peer-bar" aria-hidden="true">
                      <span className="map-peer-bar-fill" style={{ width: `${edge.percent}%` }} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {samples.length > 0 ? (
        <section className="map-block" aria-label={COPY.mapRegionSamplesTitle}>
          <h3 className="map-block-title">{COPY.mapRegionSamplesTitle}</h3>
          <ul className="map-samples">
            {samples.map((sample) => (
              <li key={sample.id}>
                <button type="button" className="map-sample" onClick={() => onLocate(sample.id)}>
                  <span className="map-sample-text">{sample.text}</span>
                  <span className="map-sample-date tabular">{sample.date}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="map-samples-note">{COPY.mapRegionSamplesNote}</p>
        </section>
      ) : null}

      <div className="map-detail-actions">
        <button type="button" className="btn btn-primary map-walk-btn" onClick={() => onWalk(selected.pivotId)}>
          {COPY.mapWalkFromRegion}
        </button>
        {selected.kind === 'tag' && selected.tagKey ? (
          <button
            type="button"
            className="btn btn-line map-tag-btn"
            onClick={() => {
              if (selected.tagName) onTag(selected.tagName);
            }}
          >
            {COPY.mapOpenTag}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function MapDetail(props: Props) {
  const selected = props.selectedId ? props.map.regions.find((r) => r.id === props.selectedId) : undefined;
  return (
    <aside ref={props.panelRef} className="map-panel" aria-label={COPY.mapDetailLabel}>
      {selected ? <RegionPanel {...props} selected={selected} /> : <OverviewPanel {...props} />}
    </aside>
  );
}