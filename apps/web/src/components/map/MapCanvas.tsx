/** 认知地图画布（M43-01 / M59-01）：SVG 等高线地形 + 可点高地节点；滚轮/双指缩放、拖拽平移、键盘可达 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { COPY } from '../../design/copy.ts';
import { mapEdgeLabel, mapNodeAria, mapNodeCount, shortMapName } from '../../design/mapCopy.ts';
import { buildContourField } from '../../domain/map/contours.ts';
import { edgeGeometry } from '../../domain/map/mapLayout.ts';
import {
  MAP_MAX_SCALE,
  MAP_MIN_SCALE,
  identityMapView,
  panMapBy,
  pinchMapAt,
  revealMapPoint,
  zoomMapAt,
  type ViewPoint,
  type ViewTransform,
} from '../../domain/map/mapView.ts';
import { MAP_HEIGHT, MAP_WIDTH, type MapEdge, type MapRegion } from '../../domain/map/mapTypes.ts';
import { IconFit, IconZoomIn, IconZoomOut } from '../icons/Icon.tsx';

type Gesture =
  | { kind: 'single'; pointerId: number; start: ViewPoint; startView: ViewTransform; moved: boolean }
  | { kind: 'pinch'; ids: [number, number]; startDist: number; startMid: ViewPoint; startView: ViewTransform };

interface Props {
  regions: readonly MapRegion[];
  edges: readonly MapEdge[];
  names: ReadonlyMap<string, string>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClear: () => void;
}

function localPoint(el: HTMLElement, clientX: number, clientY: number): ViewPoint {
  const rect = el.getBoundingClientRect();
  return { x: clientX - rect.left, y: clientY - rect.top };
}

export function MapCanvas({ regions, edges, names, selectedId, onSelect, onClear }: Props) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<ViewTransform>(identityMapView);
  const viewRef = useRef(view);
  viewRef.current = view;
  const [dragging, setDragging] = useState(false);
  const pointersRef = useRef(new Map<number, ViewPoint>());
  const gestureRef = useRef<Gesture | null>(null);

  const field = useMemo(
    () => buildContourField(regions.map((r) => ({ id: r.id, x: r.x, y: r.y, radius: r.radius, height: r.height }))),
    [regions],
  );
  const byId = useMemo(() => new Map(regions.map((r) => [r.id, r])), [regions]);
  const edgeLines = useMemo(
    () =>
      edges.flatMap((edge) => {
        const a = byId.get(edge.a);
        const b = byId.get(edge.b);
        return a && b ? [{ edge, ...edgeGeometry(a, b) }] : [];
      }),
    [edges, byId],
  );
  const peerIds = useMemo(() => {
    const set = new Set<string>();
    if (selectedId === null) return set;
    for (const edge of edges) {
      if (edge.a === selectedId) set.add(edge.b);
      else if (edge.b === selectedId) set.add(edge.a);
    }
    return set;
  }, [edges, selectedId]);

  const zoomAtLocal = useCallback((px: number, py: number, factor: number) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setView((prev) => zoomMapAt(prev, px, py, factor, rect.width, rect.height));
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAtLocal(event.clientX - rect.left, event.clientY - rect.top, Math.exp(-event.deltaY * 0.0016));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAtLocal]);

  // 从面板（总览 / 相连高地）选中一片不在放大可视区里的高地时，平移把它带回视野
  useEffect(() => {
    if (!selectedId) return;
    const region = byId.get(selectedId);
    const el = canvasRef.current;
    if (!region || !el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const point = { x: (region.x / MAP_WIDTH) * rect.width, y: (region.y / MAP_HEIGHT) * rect.height };
    setView((prev) => revealMapPoint(prev, point, rect.width, rect.height));
  }, [selectedId, byId]);

  const zoomByButton = (factor: number) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    zoomAtLocal(rect.width / 2, rect.height / 2, factor);
  };

  const reset = () => setView(identityMapView());

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if ((event.target as HTMLElement).closest('button')) return;
    const el = canvasRef.current;
    if (!el) return;
    const point = localPoint(el, event.clientX, event.clientY);
    pointersRef.current.set(event.pointerId, point);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 浏览器拒绝捕获时手势仍可继续，只是移出画布会丢失指针
    }
    const count = pointersRef.current.size;
    if (count === 1) {
      gestureRef.current = {
        kind: 'single',
        pointerId: event.pointerId,
        start: point,
        startView: viewRef.current,
        moved: false,
      };
      return;
    }
    if (count === 2) {
      const entries = [...pointersRef.current.entries()];
      const [ia, pa] = entries[0]!;
      const [ib, pb] = entries[1]!;
      const startMid = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
      const startDist = Math.hypot(pa.x - pb.x, pa.y - pb.y) || 1;
      gestureRef.current = {
        kind: 'pinch',
        ids: [ia, ib],
        startDist,
        startMid,
        startView: viewRef.current,
      };
      setDragging(true);
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    const el = canvasRef.current;
    if (!el) return;
    const point = localPoint(el, event.clientX, event.clientY);
    pointersRef.current.set(event.pointerId, point);
    const gesture = gestureRef.current;
    if (!gesture) return;
    const rect = el.getBoundingClientRect();

    if (gesture.kind === 'pinch') {
      if (!gesture.ids.includes(event.pointerId)) return;
      const pa = pointersRef.current.get(gesture.ids[0]);
      const pb = pointersRef.current.get(gesture.ids[1]);
      if (!pa || !pb) return;
      const dist = Math.hypot(pa.x - pb.x, pa.y - pb.y) || 1;
      const mid = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
      setView(pinchMapAt(gesture.startView, gesture.startMid, mid, dist / gesture.startDist, rect.width, rect.height));
      return;
    }

    if (gesture.pointerId !== event.pointerId) return;
    const dx = point.x - gesture.start.x;
    const dy = point.y - gesture.start.y;
    if (!gesture.moved && Math.hypot(dx, dy) > 4) {
      gesture.moved = true;
      setDragging(true);
    }
    if (!gesture.moved || gesture.startView.scale <= MAP_MIN_SCALE + 0.0001) return;
    setView(panMapBy(gesture.startView, dx, dy, rect.width, rect.height));
  };

  const finishPointer = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const gesture = gestureRef.current;
    if (!gesture) return;

    if (gesture.kind === 'pinch') {
      if (!gesture.ids.includes(event.pointerId)) return;
      const [remainingId, remaining] = [...pointersRef.current.entries()][0] ?? [];
      if (!cancelled && remainingId !== undefined && remaining) {
        gestureRef.current = {
          kind: 'single',
          pointerId: remainingId,
          start: remaining,
          startView: viewRef.current,
          moved: true,
        };
        setDragging(true);
      } else {
        gestureRef.current = null;
        setDragging(false);
      }
      return;
    }

    if (gesture.pointerId !== event.pointerId) return;
    if (!cancelled && !gesture.moved) onClear();
    gestureRef.current = null;
    setDragging(false);
  };

  const canReset = view.scale > 1.001 || view.tx !== 0 || view.ty !== 0;
  const inv = 1 / view.scale;
  const sceneStyle: CSSProperties & Record<'--map-inv', string> = {
    transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`,
    '--map-inv': String(inv),
  };

  return (
    <div
      ref={canvasRef}
      className={`map-canvas${dragging ? ' is-dragging' : ''}${view.scale > 1.001 ? ' is-zoomed' : ''}`}
      role="group"
      aria-label={COPY.mapStageLabel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => finishPointer(event, false)}
      onPointerCancel={(event) => finishPointer(event, true)}
      onDoubleClick={(event) => {
        if (!(event.target as HTMLElement).closest('button')) reset();
      }}
    >
      <div className="map-scene" style={sceneStyle}>
        <svg
          className="map-svg"
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <radialGradient id="map-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--map-node-core)" stopOpacity="0.85" />
              <stop offset="38%" stopColor="var(--map-node)" stopOpacity="0.34" />
              <stop offset="100%" stopColor="var(--map-node)" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="map-vignette" cx="50%" cy="46%" r="76%">
              <stop offset="0%" stopColor="var(--map-bg-deep)" stopOpacity="0" />
              <stop offset="68%" stopColor="var(--map-bg-deep)" stopOpacity="0.14" />
              <stop offset="100%" stopColor="var(--map-bg-deep)" stopOpacity="0.82" />
            </radialGradient>
          </defs>
          <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="var(--map-bg)" />
          <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#map-vignette)" />

          {field.levels.map((level) => (
            <path
              key={level.fraction}
              d={level.d}
              fill="none"
              stroke={level.major ? 'var(--map-line-strong)' : 'var(--map-line)'}
              strokeWidth={level.major ? 1.15 : 0.8}
              strokeLinecap="round"
            />
          ))}

          <g>
            {field.stars.map((star, index) => (
              <circle
                key={index}
                cx={star.x}
                cy={star.y}
                r={star.r}
                fill="var(--map-star)"
                opacity={star.opacity}
              />
            ))}
          </g>

          {edgeLines.map(({ edge, d, lx, ly }) => {
            const hot = selectedId !== null && (edge.a === selectedId || edge.b === selectedId);
            const dim = selectedId !== null && !hot;
            return (
              <g key={`${edge.a}>${edge.b}`} opacity={dim ? 0.16 : hot ? 1 : 0.72}>
                <path
                  d={d}
                  fill="none"
                  stroke={hot ? 'var(--map-node)' : 'var(--map-edge)'}
                  strokeWidth={hot ? 1.5 : 1}
                  strokeLinecap="round"
                />
                {hot ? (
                  <>
                    <circle cx={lx} cy={ly} r={2.2 * inv} fill="var(--map-node)" />
                    <text
                      x={lx}
                      y={ly - 7 * inv}
                      textAnchor="middle"
                      fontSize={11 * inv}
                      fill="var(--map-ink)"
                      strokeWidth={3 * inv}
                      className="map-edge-label"
                    >
                      {mapEdgeLabel(edge.percent)}
                    </text>
                  </>
                ) : null}
              </g>
            );
          })}

          {regions.map((region) => {
            const selected = selectedId === region.id;
            const dim = selectedId !== null && !selected && !peerIds.has(region.id);
            const glowR = 22 + 30 * region.height;
            return (
              <g key={region.id} opacity={dim ? 0.32 : 1} className={selected ? 'map-peak is-selected' : 'map-peak'}>
                <circle cx={region.x} cy={region.y} r={glowR} fill="url(#map-glow)" />
                <circle cx={region.x} cy={region.y} r={selected ? 10.5 : 8} fill="none" stroke="var(--map-node)" strokeWidth="1" opacity={selected ? 0.95 : 0.34} />
                <circle cx={region.x} cy={region.y} r={selected ? 5.4 : 4} fill="var(--map-node-core)" />
              </g>
            );
          })}
        </svg>

        <div className="map-nodes">
          {regions.map((region) => {
            const name = names.get(region.id) ?? region.name;
            const selected = selectedId === region.id;
            const dim = selectedId !== null && !selected && !peerIds.has(region.id);
            const labelAbove = region.y > MAP_HEIGHT * 0.74;
            return (
              <button
                key={region.id}
                type="button"
                className={`map-node${selected ? ' is-selected' : ''}${dim ? ' is-dim' : ''}${labelAbove ? ' is-label-top' : ''}`}
                style={{ left: `${(region.x / MAP_WIDTH) * 100}%`, top: `${(region.y / MAP_HEIGHT) * 100}%` }}
                aria-pressed={selected}
                aria-label={mapNodeAria(name, region.count, selected)}
                title={name}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelect(region.id);
                }}
                onPointerDown={(event) => event.stopPropagation()}
              >
                <span className="map-node-label" aria-hidden="true">
                  {shortMapName(name)}
                </span>
                {selected ? (
                  <span className="map-node-count tabular" aria-hidden="true">
                    {mapNodeCount(region.count)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="map-zoom" role="group" aria-label={COPY.mapZoomControls}>
        <button
          type="button"
          className="map-zoom-btn"
          onClick={() => zoomByButton(1.35)}
          aria-label={COPY.mapZoomIn}
          title={COPY.mapZoomIn}
          disabled={view.scale >= MAP_MAX_SCALE - 0.001}
        >
          <IconZoomIn size={16} />
        </button>
        <button
          type="button"
          className="map-zoom-btn"
          onClick={() => zoomByButton(1 / 1.35)}
          aria-label={COPY.mapZoomOut}
          title={COPY.mapZoomOut}
          disabled={view.scale <= MAP_MIN_SCALE + 0.001}
        >
          <IconZoomOut size={16} />
        </button>
        <button
          type="button"
          className="map-zoom-btn map-zoom-reset"
          onClick={reset}
          aria-label={COPY.mapZoomReset}
          title={COPY.mapZoomReset}
          disabled={!canReset}
        >
          <IconFit size={15} />
        </button>
      </div>
    </div>
  );
}
