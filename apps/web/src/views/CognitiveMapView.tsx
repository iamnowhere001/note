/**
 * 认知地图（M43-01 / ADR-0028；ADR-0032 接入可选大模型）：
 * 把全部笔记在本机即时汇成一片等高线地形；默认不联网、不上传。
 * 只有用户开启大模型增强并点击「用大模型解读」时，才把提示模板限定的片段发往所选服务并写回本机缓存。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { requestMapInsight } from '../api/llm.ts';
import { COPY } from '../design/copy.ts';
import { llmErrorText, llmProviderPreset } from '../design/llmCopy.ts';
import { mapExportDate, mapExportSubtitle, mapRegionFacts, mapSubtitle } from '../design/mapCopy.ts';
import { IconDownload, IconMap, IconShuffle, IconSparkles } from '../components/icons/Icon.tsx';
import { MapCanvas } from '../components/map/MapCanvas.tsx';
import { MapDetail, type MapAiNotice } from '../components/map/MapDetail.tsx';
import { MapRegionList } from '../components/map/MapRegionList.tsx';
import { cachedCognitiveMap } from '../domain/map/cognitiveMapCache.ts';
import type { MapNoteInput } from '../domain/map/cognitiveMap.ts';
import { MAP_WINDOWS, type MapWindow } from '../domain/map/mapWindow.ts';
import { buildMapPosterSvg, mapPosterFilename, readMapPosterPalette } from '../domain/map/mapExport.ts';
import {
  collectMapSnippets,
  mapAgeDays,
  mapNoticeSeen,
  mapReadingFor,
  mapSendSummary,
  markMapNoticeSeen,
  readLlmMap,
  regionDisplayName,
  type MapAiCache,
} from '../domain/map/mapInsight.ts';
import { startOfLocalDay, type NoteView } from '../domain/notes/view.ts';
import { readActiveLlmConfig } from '../domain/prefs/llmPrefs.ts';
import { readReviewPrefs, withScopeTag, writeReviewPrefs } from '../domain/review/reviewPrefs.ts';
import { downloadBytes } from '../domain/transfer/download.ts';
import { startWalkFromNote } from '../domain/walk/walkSession.ts';
import { useLlmTaskReady } from '../hooks/useLlm.ts';
import { RECALL_KICKERS } from '../design/viewLazyCopy.ts';
import '../styles/map.css';
import '../styles/page.css';
import '../styles/map-layout.css';
import '../styles/recall-lens.css';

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
  // 建图只跟笔记集合与「当天」走：分钟时钟不驱动地形重排，同一份笔记 + 时间窗 + 当天复用缓存结果（M95-02）
  const dayNow = useMemo(() => startOfLocalDay(now), [now]);
  const [win, setWin] = useState<MapWindow>('all');
  // 切时间窗只换笔记子集，仍走同一套确定性建图：地形重排但不换布局算法
  const map = useMemo(() => cachedCognitiveMap(notes, win, dayNow), [notes, win, dayNow]);

  const [ai, setAi] = useState<MapAiCache | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiStopped, setAiStopped] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<MapAiNotice | null>(null);
  const askSeq = useRef(0);
  const llmReady = useLlmTaskReady('map.insight');
  useEffect(() => {
    // 地图重算后作废仍在途的大模型请求，避免旧解读落到新地形上
    askSeq.current += 1;
    setAi(readLlmMap(map));
    setAiBusy(false);
    setAiStopped(false);
    setAiError(null);
    setAiNotice(null);
  }, [map]);

  const [selectedRaw, setSelectedRaw] = useState<string | null>(null);
  const selectedId = selectedRaw && map.regions.some((r) => r.id === selectedRaw) ? selectedRaw : null;
  const panelRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<string | null>(null);
  const [scopeNotice, setScopeNotice] = useState<string | null>(null);

  const pickRegion = useCallback((id: string, key: string) => {
    triggerRef.current = key;
    setSelectedRaw(id);
  }, []);

  const selectFromCanvas = useCallback((id: string) => {
    triggerRef.current = null;
    setSelectedRaw(id);
  }, []);

  // 窄屏上下堆叠：在地图上点了一片高地，把下方的详情面板从顶部（返回按钮）带进视野
  useEffect(() => {
    if (selectedId === null) return;
    if (!window.matchMedia?.('(max-width: 1239px)').matches) return;
    const frame = window.requestAnimationFrame(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      panelRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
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

  // 把标签高地设为今天的每日回顾范围（R7 收尾）：只写本机偏好，不联网
  const setScope = useCallback((tagKey: string, _tagName: string) => {
    writeReviewPrefs(withScopeTag(readReviewPrefs(), tagKey));
    setScopeNotice(tagKey);
  }, []);

  const openWalk = useCallback(
    (noteId: string) => {
      startWalkFromNote(noteId);
      onWalk();
    },
    [onWalk],
  );

  // 保存地形图：按当前令牌生成独立 SVG（本机生成，不联网；颜色只从 --map-* 读取）
  const savePoster = useCallback(() => {
    if (typeof document === 'undefined') return;
    const palette = readMapPosterPalette(getComputedStyle(document.documentElement));
    const svg = buildMapPosterSvg(map, names, palette, {
      title: COPY.mapExportTitle,
      subtitle: mapExportSubtitle(map.total, map.regions.length),
      footer: COPY.mapExportFooter,
      date: mapExportDate(now),
    });
    downloadBytes(new TextEncoder().encode(svg), mapPosterFilename(now), 'image/svg+xml;charset=utf-8');
  }, [map, names, now]);

  // 按需请求大模型解读：只发提示模板限定的高地信息与代表笔记摘录，结果写回本机缓存
  const runInsight = useCallback(async () => {
    const config = readActiveLlmConfig();
    if (!config || aiBusy) return;
    const seq = askSeq.current + 1;
    askSeq.current = seq;
    setAiBusy(true);
    setAiStopped(false);
    setAiError(null);
    const res = await requestMapInsight(config, map, collectMapSnippets(map, notesById));
    if (askSeq.current !== seq) return;
    setAiBusy(false);
    if (res.ok) setAi(res.value);
    else setAiError(llmErrorText(res.code));
  }, [aiBusy, map, notesById]);

  // 停止等待：不等本次请求，后台跑完后照常写本机缓存并记用量；迟到的结果不再改动界面
  const stopInsight = useCallback(() => {
    if (!aiBusy) return;
    askSeq.current += 1;
    setAiBusy(false);
    setAiStopped(true);
    setAiError(null);
  }, [aiBusy]);

  // 首次点按先出送前预览（每设备一次，M131-01）；确认后才真正发请求，取消不发也不标记
  const askLlm = useCallback(() => {
    if (aiBusy) return;
    // 停止等待后后台可能已把解读写回本机缓存：再点优先直接展示，不重复请求
    if (aiStopped) {
      const cached = readLlmMap(map);
      if (cached) {
        setAi(cached);
        setAiStopped(false);
        setAiError(null);
        return;
      }
    }
    const config = readActiveLlmConfig();
    if (!config) return;
    if (!mapNoticeSeen()) {
      setAiError(null);
      setAiNotice({
        providerLabel: llmProviderPreset(config.provider).label,
        model: config.model,
        summary: mapSendSummary(map, collectMapSnippets(map, notesById)),
      });
      return;
    }
    void runInsight();
  }, [aiBusy, aiStopped, map, notesById, runInsight]);

  const confirmLlm = useCallback(() => {
    setAiStopped(false);
    markMapNoticeSeen();
    setAiNotice(null);
    void runInsight();
  }, [runInsight]);

  const cancelLlm = useCallback(() => setAiNotice(null), []);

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
          <p className="page-kicker">{RECALL_KICKERS.map}</p>
          <h1 className="page-title">{COPY.navCognitiveMap}</h1>
          <p className="page-sub map-sub">{mapSubtitle(map.total, map.regions.length)}</p>
        </div>
        <div className="page-head-actions">
          <div className="seg map-window" role="group" aria-label={COPY.mapWindowLabel}>
            {MAP_WINDOWS.map((w) => (
              <button
                key={w}
                type="button"
                className="seg-btn map-window-btn"
                aria-pressed={win === w}
                onClick={() => setWin(w)}
              >
                {w === 'all' ? COPY.mapWindowAll : w === 'd90' ? COPY.mapWindowD90 : COPY.mapWindowYear}
              </button>
            ))}
          </div>
          {map.regions.length > 0 ? (
            <button type="button" className="btn btn-line map-export-btn" onClick={savePoster}>
              <IconDownload size={14} />
              {COPY.mapExport}
            </button>
          ) : null}
          <button type="button" className="btn btn-line map-walk-entry" onClick={onWalk}>
            <IconShuffle size={14} />
            {COPY.mapWalkEntry}
          </button>
        </div>
      </div>

      {map.regions.length === 0 ? (
        <div className="map-empty paper-empty" role="status">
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
          <div className={`map-layout${selectedId ? ' is-detail' : ''}`}>
            <section className="map-stage" aria-label={COPY.mapStageLabel}>
              <div className="map-stage-bar">
                <span className="map-stage-name">
                  <IconMap size={13} />
                  {COPY.mapStageKicker}
                </span>
                <span className="map-stage-hint">
                  <span className="map-hint-fine">{COPY.mapCanvasHint}</span>
                  <span className="map-hint-coarse">{COPY.mapCanvasHintCoarse}</span>
                </span>
              </div>
              <div className="map-frame">
                <MapCanvas
                  regions={map.regions}
                  edges={map.edges}
                  names={names}
                  selectedId={selectedId}
                  onSelect={selectFromCanvas}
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
              onScope={setScope}
              scopeNotice={scopeNotice}
              llmReady={llmReady}
              aiBusy={aiBusy}
              aiStopped={aiStopped}
              aiError={aiError}
              onAskLlm={askLlm}
              onStopLlm={stopInsight}
              aiNotice={aiNotice}
              onConfirmLlm={confirmLlm}
              onCancelLlm={cancelLlm}
              panelRef={panelRef}
              triggerRef={triggerRef}
            />
            {selectedId === null ? (
              <MapRegionList regions={map.regions} names={names} onPick={pickRegion} />
            ) : null}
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