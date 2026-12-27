/** 认知地图右侧面板（M43-01 / M59-01）：总览态（解读 / 数据 / 之最 / 一览）与选中态（详情 / 牵引 / 代表笔记 / 出发） */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { copyText } from '../../app/clipboard.ts';
import { COPY } from '../../design/copy.ts';
import {
  MAP_AI_NOTICE_COPY,
  MAP_NEXT_COPY,
  mapAiPreviewBody,
  mapAiPreviewTitle,
  mapEdgePairMeta,
  mapEdgePairName,
  mapRegionLine,
  mapRegionRiseLabel,
} from '../../design/mapCopy.ts';
import { mapAgeDays, type MapAiCache, type MapReading, type MapSendSummary } from '../../domain/map/mapInsight.ts';
import { type CognitiveMap, type MapNoteInput, type MapRegion } from '../../domain/map/cognitiveMap.ts';
import { IconSparkles } from '../icons/Icon.tsx';
import { MapRegionPanel } from './MapRegionPanel.tsx';
import '../../styles/map-next.css';
import '../../styles/map-ai-preview.css';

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
  /** 把标签高地设为今天的每日回顾范围（R7 收尾） */
  onScope?: (tagKey: string, tagName: string) => void;
  scopeNotice?: string | null;
  /** 大模型增强已开启且配置完整（未开启时不渲染任何大模型入口） */
  llmReady: boolean;
  aiBusy: boolean;
  /** 点了「停止」：不再等待本次解读；后台跑完后写本机缓存并记用量 */
  aiStopped: boolean;
  aiError: string | null;
  onAskLlm: () => void;
  onStopLlm: () => void;
  /** 首次发送预览（M131-01）：未确认前不发请求；null 表示未打开预览 */
  aiNotice: MapAiNotice | null;
  onConfirmLlm: () => void;
  onCancelLlm: () => void;
  panelRef?: RefObject<HTMLElement | null>;
}

export interface MapAiNotice {
  providerLabel: string;
  model: string;
  summary: MapSendSummary;
}

interface ReadingBlockProps {
  reading: MapReading;
  canAsk: boolean;
  busy: boolean;
  stopped: boolean;
  error: string | null;
  onAsk: () => void;
  onStop: () => void;
  /** 大模型解读 2.0 的「可以接着写」（旧缓存没有这一项）；每条点一下复制 */
  next?: readonly string[];
  /** 首次发送预览（M131-01）：先看发给谁、发多少，确认后才会请求 */
  notice: MapAiNotice | null;
  onConfirmNotice: () => void;
  onCancelNotice: () => void;
}

function NextSteps({ items }: { items: readonly string[] }) {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  const copy = async (item: string) => {
    // 复制失败不弹错，保留按钮可再点
    if (!(await copyText(item))) return;
    setCopied(item);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), 2000);
  };
  return (
    <div className="map-next" aria-label={MAP_NEXT_COPY.title}>
      <p className="map-next-title">{MAP_NEXT_COPY.title}</p>
      <ul className="map-next-list">
        {items.map((item) => (
          <li key={item}>
            <button
              type="button"
              className="map-next-item"
              title={MAP_NEXT_COPY.itemTitle}
              onClick={() => void copy(item)}
            >
              <span className="map-next-text">{item}</span>
              <span className="map-next-copy" aria-live="polite">
                {copied === item ? MAP_NEXT_COPY.copied : MAP_NEXT_COPY.copy}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="map-next-hint">{MAP_NEXT_COPY.hint}</p>
    </div>
  );
}

function ReadingBlock({ reading, canAsk, busy, stopped, error, onAsk, onStop, next, notice, onConfirmNotice, onCancelNotice }: ReadingBlockProps) {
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
      {isAi && next && next.length > 0 ? <NextSteps items={next} /> : null}
      {notice ? (
        <div className="map-ai-preview pop-in" role="group" aria-label={MAP_AI_NOTICE_COPY.groupLabel}>
          <p className="map-ai-preview-title">{mapAiPreviewTitle(notice.providerLabel, notice.model)}</p>
          <p className="map-ai-preview-body">{mapAiPreviewBody(notice.summary)}</p>
          <div className="map-ai-actions">
            <button type="button" className="btn btn-line btn-sm" onClick={onConfirmNotice}>
              {MAP_AI_NOTICE_COPY.send}
            </button>
            <button type="button" className="btn btn-text btn-sm" onClick={onCancelNotice}>
              {MAP_AI_NOTICE_COPY.cancel}
            </button>
          </div>
        </div>
      ) : null}
      {canAsk && !isAi && !notice ? (
        <button type="button" className="btn btn-text btn-sm map-ai-btn" disabled={busy} onClick={onAsk}>
          {busy ? COPY.llmMapBusy : COPY.llmMapAsk}
        </button>
      ) : null}
      {busy ? (
        <button type="button" className="btn btn-text btn-sm map-ai-btn" onClick={onStop}>
          {COPY.llmStop}
        </button>
      ) : null}
      {stopped && !busy && !error ? (
        <p className="map-ai-error" role="status" aria-live="polite">
          <span>{COPY.llmStopped}</span>
          {canAsk && !isAi ? (
            <button type="button" className="btn btn-text btn-sm map-ai-retry" onClick={onAsk}>
              {MAP_AI_NOTICE_COPY.retry}
            </button>
          ) : null}
        </p>
      ) : null}
      {error ? (
        <p className="map-ai-error" role="status" aria-live="polite">
          <span>{error}</span>
          {canAsk && !isAi ? (
            <button type="button" className="btn btn-text btn-sm map-ai-retry" disabled={busy} onClick={onAsk}>
              {MAP_AI_NOTICE_COPY.retry}
            </button>
          ) : null}
        </p>
      ) : null}
    </section>
  );
}

type OverviewProps = Pick<Props, 'map' | 'names' | 'reading' | 'now' | 'ai' | 'llmReady' | 'aiBusy' | 'aiStopped' | 'aiError' | 'onAskLlm' | 'onStopLlm' | 'aiNotice' | 'onConfirmLlm' | 'onCancelLlm'> & {
  onPick: (id: string, triggerKey: string) => void;
};

function OverviewPanel({
  map,
  names,
  reading,
  now,
  ai,
  llmReady,
  aiBusy,
  aiStopped,
  aiError,
  onAskLlm,
  onStopLlm,
  aiNotice,
  onConfirmLlm,
  onCancelLlm,
  onPick,
}: OverviewProps) {
  const nameOf = (region: MapRegion) => names.get(region.id) ?? region.name;
  const byId = new Map(map.regions.map((r) => [r.id, r]));
  const largest = map.highlights.largestId ? byId.get(map.highlights.largestId) : undefined;
  const oldest = map.highlights.oldestId ? byId.get(map.highlights.oldestId) : undefined;
  const recent = map.highlights.recentId ? byId.get(map.highlights.recentId) : undefined;
  const strongest = map.highlights.strongestEdge;
  const earliestAt = map.regions.reduce((min, r) => Math.min(min, r.oldestAt), Number.POSITIVE_INFINITY);
  const ageDays = Number.isFinite(earliestAt) ? mapAgeDays(earliestAt, now) : 0;

  const highlights: Array<{
    key: string;
    label: string;
    region: MapRegion;
    name: string;
    meta: string;
  }> = [];
  if (largest) {
    highlights.push({
      key: 'largest',
      label: COPY.mapHighlightLargest,
      region: largest,
      name: nameOf(largest),
      meta: mapRegionLine(largest.count, Math.round(largest.share * 100)),
    });
  }
  if (oldest) {
    highlights.push({
      key: 'oldest',
      label: COPY.mapHighlightOldest,
      region: oldest,
      name: nameOf(oldest),
      meta: mapRegionLine(oldest.count, Math.round(oldest.share * 100)),
    });
  }
  if (recent) {
    highlights.push({
      key: 'recent',
      label: COPY.mapHighlightRecent,
      region: recent,
      name: nameOf(recent),
      meta: mapRegionLine(recent.count, Math.round(recent.share * 100)),
    });
  }
  if (strongest) {
    const a = byId.get(strongest.a);
    const b = byId.get(strongest.b);
    if (a && b) {
      const aName = nameOf(a);
      const bName = nameOf(b);
      highlights.push({
        key: 'strongest',
        label: COPY.mapHighlightStrongest,
        region: a,
        name: mapEdgePairName(aName, bName),
        meta: mapEdgePairMeta(strongest.percent),
      });
    }
  }

  return (
    <div className="map-panel-body">
      <p className="map-panel-kicker">{COPY.mapPanelOverview}</p>
      <ReadingBlock
        reading={reading}
        canAsk={llmReady}
        busy={aiBusy}
        stopped={aiStopped}
        error={aiError}
        onAsk={onAskLlm}
        onStop={onStopLlm}
        next={ai?.next}
        notice={aiNotice}
        onConfirmNotice={onConfirmLlm}
        onCancelNotice={onCancelLlm}
      />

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
                data-map-trigger={`hl:${item.key}`}
                onClick={() => onPick(item.region.id, `hl:${item.key}`)}
              >
                <span className="map-highlight-label">{item.label}</span>
                <span className="map-highlight-name">{item.name}</span>
                <span className="map-highlight-meta tabular">{item.meta}</span>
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
            const sharePct = Math.round(region.share * 100);
            return (
              <li key={region.id}>
                <button
                  type="button"
                  className="map-region-row"
                  data-map-trigger={`row:${region.id}`}
                  onClick={() => onPick(region.id, `row:${region.id}`)}
                >
                  <span className="map-region-row-main">
                    <span className="map-region-row-lead">
                      <span className="map-region-row-name">{nameOf(region)}</span>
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
                    <span className="map-region-row-meta tabular">
                      {mapRegionLine(region.count, sharePct)}
                    </span>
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
    </div>
  );
}

export function MapDetail(props: Props) {
  const selected = props.selectedId ? props.map.regions.find((r) => r.id === props.selectedId) : undefined;
  const internalRef = useRef<HTMLElement | null>(null);
  const prevSelected = useRef<string | null>(null);
  const overviewScroll = useRef(0);
  const triggerKey = useRef<string | null>(null);
  const pickedFromPanel = useRef(false);
  const { panelRef, selectedId, onSelect } = props;

  const setAside = useCallback(
    (el: HTMLElement | null) => {
      internalRef.current = el;
      if (panelRef) panelRef.current = el;
    },
    [panelRef],
  );

  const choose = useCallback(
    (id: string, key: string) => {
      pickedFromPanel.current = true;
      triggerKey.current = key;
      onSelect(id);
    },
    [onSelect],
  );

  const back = useCallback(() => onSelect(null), [onSelect]);

  // 总览 ↔ 详情切换：重置/恢复面板滚动位置，并把焦点交还给返回按钮或原触发项
  useLayoutEffect(() => {
    const panel = panelRef?.current ?? internalRef.current;
    const prev = prevSelected.current;
    const next = selectedId;
    if (prev === null && next !== null) {
      if (panel) {
        overviewScroll.current = panel.scrollTop;
        panel.scrollTop = 0;
      }
      if (pickedFromPanel.current) {
        panel?.querySelector<HTMLButtonElement>('.map-back')?.focus({ preventScroll: true });
      }
    } else if (prev !== null && next !== null && prev !== next) {
      if (panel) panel.scrollTop = 0;
      if (pickedFromPanel.current) {
        panel?.querySelector<HTMLButtonElement>('.map-back')?.focus({ preventScroll: true });
      }
    } else if (prev !== null && next === null) {
      if (panel) panel.scrollTop = overviewScroll.current;
      const key = triggerKey.current;
      if (key && panel) {
        const target = Array.from(panel.querySelectorAll<HTMLElement>('[data-map-trigger]')).find(
          (el) => el.dataset.mapTrigger === key,
        );
        target?.focus({ preventScroll: true });
      }
      triggerKey.current = null;
    }
    pickedFromPanel.current = false;
    prevSelected.current = next;
  }, [panelRef, selectedId]);

  return (
    <aside
      ref={setAside}
      className="panel map-panel"
      aria-label={selected ? COPY.mapDetailLabel : COPY.mapPanelOverview}
    >
      {selected ? (
        <MapRegionPanel
          map={props.map}
          names={props.names}
          selected={selected}
          now={props.now}
          notesById={props.notesById}
          onLocate={props.onLocate}
          onWalk={props.onWalk}
          onTag={props.onTag}
          onPeerSelect={(id) => choose(id, `row:${id}`)}
          onBack={back}
          onScope={(key, name) => props.onScope?.(key, name)}
          scopeNotice={props.scopeNotice ?? null}
        />
      ) : (
        <OverviewPanel
          map={props.map}
          names={props.names}
          reading={props.reading}
          now={props.now}
          ai={props.ai}
          llmReady={props.llmReady}
          aiBusy={props.aiBusy}
          aiStopped={props.aiStopped}
          aiError={props.aiError}
          onAskLlm={props.onAskLlm}
          onStopLlm={props.onStopLlm}
          aiNotice={props.aiNotice}
          onConfirmLlm={props.onConfirmLlm}
          onCancelLlm={props.onCancelLlm}
          onPick={choose}
        />
      )}
    </aside>
  );
}
