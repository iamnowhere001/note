/** 认知地图画布（M43-01）：SVG 等高线地形 + 可点高地节点；支持滚轮/按钮缩放、鼠标拖动平移与键盘可达 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { COPY } from '../../design/copy.ts';
import { mapEdgeLabel, mapNodeAria, mapNodeCount } from '../../design/mapCopy.ts';
import { buildContourField } from '../../domain/map/contours.ts';
import { MAP_HEIGHT, MAP_WIDTH, type MapEdge, type MapRegion } from '../../domain/map/cognitiveMap.ts';
import { IconMap } from '../Icon.tsx';

const MIN_SCALE = 1;
const MAX_SCALE = 2.4;

interface ViewTransform {
  scale: number;
  tx: number;
  ty: number;
}

const IDENTITY: ViewTransform = { scale: 1, tx: 0, ty: 0 };

function clampTransform(next: ViewTransform, width: number, height: number): ViewTransform {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next.scale));
  const minTx = width - width * scale;
  const minTy = height - height * scale;
  return {
    scale,
    tx: Math.min(0, Math.max(minTx, next.tx)),
    ty: Math.min(0, Math.max(minTy, next.ty)),
  };
}

function edgeGeometry(a: MapRegion, b: MapRegion): { d: string; lx: number; ly: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const sign = (a.id.length + b.id.length) % 2 === 0 ? 1 : -1;
  const bend = sign * Math.min(24, 8 + len * 0.055);
  const cx = (a.x + b.x) / 2 + (-dy / len) * bend;
  const cy = (a.y + b.y) / 2 + (dx / len) * bend;
  const lx = 0.25 * a.x + 0.5 * cx + 0.25 * b.x;
  const ly = 0.25 * a.y + 0.5 * cy + 0.25 * b.y;
  return { d: `M${a.x} ${a.y}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`, lx, ly };
}

interface Props {
  regions: readonly MapRegion[];
  edges: readonly MapEdge[];
  names: ReadonlyMap<string, string>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClear: () => void;
}

export function MapCanvas({ regions, edges, names, selectedId, onSelect, onClear }: Props) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<ViewTransform>(IDENTITY);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ px: number; py: number; tx: number; ty: number; moved: boolean; pointerId: number } | null>(null);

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

  const zoomAt = useCallback((clientX: number, clientY: number, factor: number) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    setView((prev) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, prev.scale * factor));
      if (Math.abs(scale - prev.scale) < 0.001) return prev;
      const sx = (px - prev.tx) / prev.scale;
      const sy = (py - prev.ty) / prev.scale;
      return clampTransform({ scale, tx: px - sx * scale, ty: py - sy * scale }, rect.width, rect.height);
    });
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * 0.0016));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const zoomByButton = (factor: number) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
  };

  const reset = () => setView(IDENTITY);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch' || event.button !== 0) return;
    if ((event.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      px: event.clientX,
      py: event.clientY,
      tx: view.tx,
      ty: view.ty,
      moved: false,
      pointerId: event.pointerId,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.px;
    const dy = event.clientY - drag.py;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (!drag.moved || view.scale <= 1) return;
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setView(clampTransform({ scale: view.scale, tx: drag.tx + dx, ty: drag.ty + dy }, rect.width, rect.height));
  };

  const finishPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved) onClear();
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const canReset = view.scale > 1.001 || view.tx !== 0 || view.ty !== 0;

  return (
    <div
      ref={canvasRef}
      className={`map-canvas${dragging ? ' is-dragging' : ''}${view.scale > 1.001 ? ' is-zoomed' : ''}`}
      role="group"
      aria-label={COPY.mapStageLabel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      onDoubleClick={(event) => {
        if (!(event.target as HTMLElement).closest('button')) reset();
      }}
    >
      <div
        className="map-scene"
        style={{ transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})` }}
      >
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
                    <circle cx={lx} cy={ly} r="2.2" fill="var(--map-node)" />
                    <text
                      x={lx}
                      y={ly - 7}
                      textAnchor="middle"
                      fontSize="11"
                      fill="var(--map-ink)"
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
            return (
              <button
                key={region.id}
                type="button"
                className={`map-node${selected ? ' is-selected' : ''}${dim ? ' is-dim' : ''}`}
                style={{ left: `${(region.x / MAP_WIDTH) * 100}%`, top: `${(region.y / MAP_HEIGHT) * 100}%` }}
                aria-pressed={selected}
                aria-label={mapNodeAria(name, region.count, selected)}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelect(region.id);
                }}
                onPointerDown={(event) => event.stopPropagation()}
              >
                <span className="map-node-label" aria-hidden="true">
                  {name}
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
          disabled={view.scale >= MAX_SCALE - 0.001}
        >
          +
        </button>
        <button
          type="button"
          className="map-zoom-btn"
          onClick={() => zoomByButton(1 / 1.35)}
          aria-label={COPY.mapZoomOut}
          title={COPY.mapZoomOut}
          disabled={view.scale <= MIN_SCALE + 0.001}
        >
          −
        </button>
        <button
          type="button"
          className="map-zoom-btn map-zoom-reset"
          onClick={reset}
          aria-label={COPY.mapZoomReset}
          title={COPY.mapZoomReset}
          disabled={!canReset}
        >
          <IconMap size={14} />
        </button>
      </div>
    </div>
  );
}