/**
 * 认知地图（M43-01 / ADR-0028）：把全部卡片在本机即时汇成一片等高线地形。
 * 标签成高地、未打标的相近卡片自成一丘；牵引线表示高地之间的内容相近。不联网、不上传。
 * 大模型接缝见 domain/map/mapInsight.ts：readLlmMap 读取本机缓存（note.map.ai.<hash>），有缓存即替换命名与解读。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { mapRegionFacts, mapSubtitle } from '../design/mapCopy.ts';
import { IconMap, IconShuffle, IconSparkles } from '../components/Icon.tsx';
import { MapCanvas } from '../components/map/MapCanvas.tsx';
import { MapDetail } from '../components/map/MapDetail.tsx';
import { buildCognitiveMap, type MapNoteInput } from '../domain/map/cognitiveMap.ts';
import {
  mapAgeDays,
  mapReadingFor,
  readLlmMap,
  regionDisplayName,
  type MapAiCache,
} from '../domain/map/mapInsight.ts';
import type { NoteView } from '../domain/notes/view.ts';
import { startWalkFromNote } from '../domain/walk/walkSession.ts';
import '../styles/map.css';

interface Props {
  notes: NoteView[];
  now: number;
  onLocate: (id: string) => void;
  onWalk: () => void;
  onBack: () => void;
  onTag: (name: string) => void;
}

const LEGEND = [
  { key: 'node', label: COPY.mapLegendNode },
  { key: 'line', label: COPY.mapLegendLine },
  { key: 'contour', label: COPY.mapLegendContour },
] as const;

export function CognitiveMapView({ notes, now, onLocate, onWalk, onBack, onTag }: Props) {
  // 建图只跟卡片集合走：now 每 30 秒走一格，不应让地形重排与重建（最近 30 天的判定沿用建图那一刻）
  const map = useMemo(() => buildCognitiveMap(notes, now), [notes]);

  const [ai, setAi] = useState<MapAiCache | null>(null);
  useEffect(() => {
    setAi(readLlmMap(map));
  }, [map]);

  const [selectedRaw, setSelectedRaw] = useState<string | null>(null);
  const selectedId = selectedRaw && map.regions.some((r) => r.id === selectedRaw) ? selectedRaw : null;
  const panelRef = useRef<HTMLElement | null>(null);

  // 窄屏上下堆叠：在地图上点了一片高地，把下方的详情面板带进视野
  useEffect(() => {
    if (selectedId === null) return;
    if (!window.matchMedia?.('(max-width: 1239px)').matches) return;
    const frame = window.requestAnimationFrame(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      panelRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedId]);

  const names = useMemo(
    () => new Map(map.regions.map((region) => [region.id, regionDisplayName(region, ai)])),
    [map, ai],
  );
  const reading = useMemo(() => mapReadingFor(map, ai), [map, ai]);
  const notesById = useMemo(() => {
    const index = new Map<string, MapNoteInput>();
    for (const note of notes) index.set(note.id, note);
    return index;
  }, [notes]);

  const openWalk = useCallback(
    (noteId: string) => {
      startWalkFromNote(noteId);
      onWalk();
    },
    [onWalk],
  );

  // Esc 退出当前高地，回到地形总览
  useEffect(() => {
    if (selectedId === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setSelectedRaw(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId]);

  const selected = selectedId ? map.regions.find((r) => r.id === selectedId) ?? null : null;
  const statusText = selected
    ? `${names.get(selected.id) ?? selected.name}，${mapRegionFacts(
        selected.count,
        Math.round(selected.share * 100),
        mapAgeDays(selected.oldestAt, now),
        selected.recentCount,
      )}`
    : '';

  return (
    <div className="map-page pb-10">
      <div className="page-head map-head">
        <div className="page-head-main">
          <h1 className="page-title">
            {COPY.navRandom} <span className="text-[var(--ink-muted)]">·</span>{' '}
            <span className="text-[var(--accent)]">{COPY.navCognitiveMap}</span>
          </h1>
          <p className="page-sub map-sub">{mapSubtitle(map.total, map.regions.length)}</p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn-line map-walk-entry" onClick={onWalk}>
            <IconShuffle size={14} />
            {COPY.mapWalkEntry}
          </button>
        </div>
      </div>

      {map.regions.length === 0 ? (
        <div className="map-empty" role="status">
          <div className="map-empty-art" aria-hidden="true">
            <IconMap size={42} />
          </div>
          <h2 className="map-empty-title">{COPY.mapEmptyTitle}</h2>
          <p className="map-empty-desc">{COPY.mapEmptyDesc}</p>
          <button type="button" className="btn btn-primary" onClick={onBack}>
            {COPY.mapEmptyAction}
          </button>
        </div>
      ) : (
        <>
          <div className="map-layout">
            <section className="map-stage" aria-label={COPY.mapStageLabel}>
              <div className="map-stage-bar">
                <span className="map-stage-name">
                  <IconMap size={13} />
                  {COPY.mapStageKicker}
                </span>
                <span className="map-stage-hint">{COPY.mapCanvasHint}</span>
              </div>
              <div className="map-frame">
                <MapCanvas
                  regions={map.regions}
                  edges={map.edges}
                  names={names}
                  selectedId={selectedId}
                  onSelect={setSelectedRaw}
                  onClear={() => setSelectedRaw(null)}
                />
                <ul className="map-legend" aria-hidden="true">
                  {LEGEND.map((item) => (
                    <li key={item.key} className={`map-legend-item is-${item.key}`}>
                      <span className="map-legend-mark" />
                      {item.label}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <MapDetail
              map={map}
              ai={ai}
              names={names}
              reading={reading}
              selectedId={selectedId}
              now={now}
              notesById={notesById}
              onSelect={setSelectedRaw}
              onLocate={onLocate}
              onWalk={openWalk}
              onTag={onTag}
              panelRef={panelRef}
            />
          </div>
          <p className="map-footnote">
            <IconSparkles size={12} />
            <span>{COPY.mapFootnote}</span>
          </p>
        </>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {statusText}
      </p>
    </div>
  );
}