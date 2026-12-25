/** 认知地图右侧面板 · 选中高地详情（R7 收尾：荒高地标记 + 设为今天的回顾范围） */
import { COPY } from '../../design/copy.ts';
import { mapNoteDate, mapPeerClueText, mapRegionFacts, mapScopeNote, mapWalkFromRegionAria } from '../../design/mapCopy.ts';
import { mapAgeDays, localRegionReading } from '../../domain/map/mapInsight.ts';
import { regionPeers, type CognitiveMap, type MapNoteInput, type MapRegion, type RegionKind } from '../../domain/map/cognitiveMap.ts';
import { richToPlain } from '../../domain/rich/richText.ts';
import { walkSnippet } from '../../domain/walk/walk.ts';
import { IconChevron } from '../icons/Icon.tsx';

const KICKER: Record<RegionKind, string> = {
  tag: COPY.mapRegionTagKicker,
  cluster: COPY.mapRegionClusterKicker,
  residual: COPY.mapRegionResidualKicker,
};

export interface RegionPanelProps {
  map: CognitiveMap;
  names: ReadonlyMap<string, string>;
  selected: MapRegion;
  now: number;
  notesById: ReadonlyMap<string, MapNoteInput>;
  onLocate: (noteId: string) => void;
  onWalk: (noteId: string) => void;
  onTag: (tagName: string) => void;
  onPeerSelect: (id: string) => void;
  onBack: () => void;
  onScope: (tagKey: string, tagName: string) => void;
  /** 本次会话里刚设为回顾范围的标签 key（用于就地确认，不是持久化状态） */
  scopeNotice: string | null;
}

export function MapRegionPanel({
  map,
  names,
  selected,
  now,
  notesById,
  onLocate,
  onWalk,
  onTag,
  onPeerSelect,
  onBack,
  onScope,
  scopeNotice,
}: RegionPanelProps) {
  const sharePercent = Math.round(selected.share * 100);
  const ageDays = mapAgeDays(selected.oldestAt, now);
  const reading = localRegionReading(selected, map, now, (r) => names.get(r.id) ?? r.name);
  const peers = regionPeers(map, selected.id);
  const displayName = names.get(selected.id) ?? selected.name;
  const isFallow = selected.recentCount === 0;
  const tagKey = selected.kind === 'tag' ? selected.tagKey : null;
  const tagName = selected.kind === 'tag' ? selected.tagName : null;
  const samples = selected.sampleIds.flatMap((id) => {
    const note = notesById.get(id);
    if (!note) return [];
    return [{ id, text: walkSnippet(richToPlain(note.content), 56), date: mapNoteDate(note.createdAt, now) }];
  });

  return (
    <div className="map-panel-body map-detail" aria-label={COPY.mapDetailLabel}>
      <button type="button" className="map-back" onClick={onBack}>
        <IconChevron size={11} className="map-back-icon" />
        {COPY.mapBackOverview}
      </button>

      <p className="map-panel-kicker">{KICKER[selected.kind]}</p>
      <h2 className="map-detail-title">{displayName}</h2>
      <p className="map-detail-facts tabular">
        {mapRegionFacts(selected.count, sharePercent, ageDays, selected.recentCount)}
        {isFallow ? <span className="map-fallow-badge">{COPY.mapRegionFallow}</span> : null}
      </p>
      {isFallow ? <p className="map-fallow-note">{COPY.mapFallowNote}</p> : null}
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
                  <button type="button" className="map-peer" onClick={() => onPeerSelect(region.id)}>
                    <span className="map-peer-top">
                      <span className="map-peer-name">{peerName}</span>
                      <span className="map-peer-pct tabular">{edge.percent}%</span>
                    </span>
                    <span className="map-peer-clue">{clue}</span>
                    <span className="map-peer-bar" aria-hidden="true">
                      <span className="map-peer-bar-fill" style={{ width: `${edge.percent}%` }} />
                    </span>
                    <span className="sr-only">{COPY.mapPeerSwitch}</span>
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
                <button type="button" className="map-sample" title={COPY.mapNoteOpen} onClick={() => onLocate(sample.id)}>
                  <span className="map-sample-text">{sample.text}</span>
                  <span className="map-sample-date tabular">{sample.date}</span>
                  <span className="sr-only">（{COPY.mapNoteOpen}）</span>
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
          <span className="sr-only">：{mapWalkFromRegionAria(displayName)}</span>
        </button>
        {tagKey && tagName ? (
          <button type="button" className="btn btn-line map-tag-btn" onClick={() => onScope(tagKey, tagName)}>
            {tagKey === scopeNotice ? COPY.mapScopeReviewDone : COPY.mapScopeReview}
          </button>
        ) : null}
        {tagKey && tagName && tagKey === scopeNotice ? (
          <p className="map-scope-note" role="status" aria-live="polite">
            {mapScopeNote(tagName)}
          </p>
        ) : null}
        {tagName ? (
          <button type="button" className="btn btn-line map-tag-btn" onClick={() => onTag(tagName)}>
            {COPY.mapOpenTag}
          </button>
        ) : null}
      </div>
    </div>
  );
}
