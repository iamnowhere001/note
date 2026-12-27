/** 九板块总图：固定 4×2 谱系 + 01 基座带 6 基石 + 左上发刊词 / 右下尾声门。
 *  选中节点才亮直接关系；右栏给层链、基石 / 出入关系、进度与主 CTA；移动端改竖向谱系。 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { toolsStats } from '../../design/copy.ts';
import { ATLAS_COPY as COPY, atlasStatsLine } from '../../design/learnAtlasCopy.ts';
import {
  ATLAS_GRAPH_STATS,
  atlasReadCount,
  atlasToolCount,
  sectionConnections,
  sectionNameOf,
  sectionsSupportedByFoundation,
  supportersOfStone,
} from '../../domain/tools/atlasGraph.ts';
import type { BookendKind } from '../../domain/tools/atlas/bookends.ts';
import { SECTION_RELATION_PAIRS } from '../../domain/tools/atlas/relations.ts';
import { FOUNDATION_STONES } from '../../domain/tools/foundation.ts';
import { loadToolsCatalog, peekToolsCatalog } from '../../domain/tools/load.ts';
import { sectionAtlasOf } from '../../domain/tools/sectionAtlas.ts';
import { nextToolToRead, toolReadCount, toolTotals } from '../../domain/tools/tools.ts';
import type { ToolsCatalog } from '../../domain/tools/types.ts';
import { IconArrowLeft } from '../icons/Icon.tsx';
import { AtlasSidePanel, type Selection } from './AtlasSidePanel.tsx';

export interface AtlasOverviewProps {
  catalog: ToolsCatalog;
  read: readonly string[];
  initialSection?: string | null;
  onBack: () => void;
  onOpenSection: (sectionId: string, focus?: string | null) => void;
  onOpenTool: (id: string) => void;
  onOpenBookend: (kind: BookendKind, chapterKey?: string | null) => void;
}

const CENTERS: Record<string, { x: number; y: number }> = {
  growth: { x: 139, y: 135 },
  decision: { x: 353, y: 135 },
  learning: { x: 567, y: 135 },
  money: { x: 781, y: 135 },
  society: { x: 139, y: 285 },
  leader: { x: 353, y: 285 },
  evolution: { x: 567, y: 285 },
  meta: { x: 781, y: 285 },
};

const STONE_X: Record<string, number> = {
  '001': 113,
  '002': 252,
  '003': 390,
  '004': 529,
  '005': 667,
  '006': 806,
};

function relationPath(a: string, b: string, index: number): string {
  const start = CENTERS[a];
  const end = CENTERS[b];
  if (!start || !end) return '';
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy) || 1;
  const normalX = -dy / length;
  const normalY = dx / length;
  const bend = (index % 2 === 0 ? 1 : -1) * Math.min(64, length * 0.18);
  const midX = (start.x + end.x) / 2 + normalX * bend;
  const midY = (start.y + end.y) / 2 + normalY * bend;
  return `M ${start.x} ${start.y} Q ${midX} ${midY} ${end.x} ${end.y}`;
}

function supportPath(sectionId: string, stoneId: string): string {
  const start = CENTERS[sectionId];
  const endX = STONE_X[stoneId];
  if (!start || !endX) return '';
  const startY = start.y + 44;
  const endY = 540;
  return `M ${start.x} ${startY} C ${start.x} ${startY + 70}, ${endX} 420, ${endX} ${endY}`;
}

function selectionFromInitial(initialSection?: string | null): Selection {
  if (!initialSection) return { kind: 'none' };
  if (initialSection === 'worldview') return { kind: 'section', id: 'worldview' };
  return CENTERS[initialSection]
    ? { kind: 'section', id: initialSection }
    : { kind: 'none' };
}

export function AtlasOverviewView(props: Omit<AtlasOverviewProps, 'catalog'>) {
  const [catalog, setCatalog] = useState<ToolsCatalog | null>(() => peekToolsCatalog());
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (catalog) return;
    let alive = true;
    setFailed(false);
    loadToolsCatalog()
      .then((data) => {
        if (alive) setCatalog(data);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt, catalog]);

  if (catalog) return <AtlasOverview catalog={catalog} {...props} />;

  return (
    <div className="learn-page tools-page">
      <div className="tools-state" role={failed ? 'alert' : 'status'}>
        {failed ? (
          <>
            <p>{COPY.toolsLoadError}</p>
            <button type="button" className="btn btn-line btn-sm" onClick={() => setAttempt((n) => n + 1)}>
              {COPY.toolsRetry}
            </button>
          </>
        ) : (
          <p>{COPY.toolsLoading}</p>
        )}
      </div>
    </div>
  );
}

export function AtlasOverview({
  catalog,
  read,
  initialSection,
  onBack,
  onOpenSection,
  onOpenTool,
  onOpenBookend,
}: AtlasOverviewProps) {
  const [selection, setSelection] = useState<Selection>(() => selectionFromInitial(initialSection));
  const next = useMemo(() => nextToolToRead(catalog, read), [catalog, read]);
  const totals = toolTotals(catalog);
  const readTotal = toolReadCount(catalog, read);
  const isActiveSection = selection.kind === 'section' ? selection.id : null;

  const linkedSections = useMemo(() => {
    if (selection.kind === 'section') {
      if (selection.id === 'worldview') {
        return new Set(sectionsSupportedByFoundation().map((group) => group.sectionId as string));
      }
      return new Set(sectionConnections(selection.id).map((connection) => connection.sectionId as string));
    }
    if (selection.kind === 'stone') {
      return new Set(supportersOfStone(selection.stoneId).map((item) => item.sectionId as string));
    }
    if (selection.kind === 'bookend') {
      return new Set(sectionsSupportedByFoundation().map((group) => group.sectionId as string));
    }
    return new Set<string>();
  }, [selection]);

  const hasSelection = selection.kind !== 'none';

  return (
    <article className="learn-page tools-page atlas-page">
      <div className="atlas-topbar">
        <button type="button" className="btn-text btn-sm learn-back" onClick={onBack}>
          <IconArrowLeft size={14} />
          {COPY.atlasBackHome}
        </button>
        <span className="atlas-top-stat tabular">{toolsStats(totals.sections, totals.tools, readTotal)}</span>
      </div>

      <header className="atlas-head">
        <p className="fd-kicker">{COPY.atlasOverviewKicker}</p>
        <h1 className="atlas-title">{COPY.atlasOverviewTitle}</h1>
        <p className="atlas-lead">{COPY.atlasOverviewLead}</p>
        <p className="atlas-stats tabular">{atlasStatsLine(ATLAS_GRAPH_STATS.sections, ATLAS_GRAPH_STATS.tools, ATLAS_GRAPH_STATS.relationPairs)}</p>
      </header>

      <div className="atlas-layout">
        <div className="atlas-stage-wrap">
          <div className="atlas-stage">
            <svg className="atlas-svg" viewBox="0 0 920 720" aria-hidden="true" focusable="false">
              {SECTION_RELATION_PAIRS.map((pair, index) => {
                const active = isActiveSection === pair.a || isActiveSection === pair.b;
                const dim = hasSelection && !active;
                return (
                  <path
                    key={`r-${pair.a}-${pair.b}`}
                    className={`atlas-edge atlas-edge-relation${active ? ' is-active' : ''}${dim ? ' is-dim' : ''}`}
                    data-a={pair.a}
                    data-b={pair.b}
                    d={relationPath(pair.a, pair.b, index)}
                  />
                );
              })}
              {sectionsSupportedByFoundation().flatMap((group) =>
                group.stones.map((stone) => {
                  const active =
                    selection.kind === 'stone'
                      ? selection.stoneId === stone.stoneId
                      : selection.kind === 'section'
                        ? selection.id === 'worldview' || selection.id === group.sectionId
                        : false;
                  const dim = hasSelection && !active;
                  return (
                    <path
                      key={`s-${group.sectionId}-${stone.stoneId}`}
                      className={`atlas-edge atlas-edge-support${active ? ' is-active' : ''}${dim ? ' is-dim' : ''}`}
                      data-section={group.sectionId}
                      data-stone={stone.stoneId}
                      d={supportPath(group.sectionId, stone.stoneId)}
                    />
                  );
                }),
              )}
            </svg>

            <button
              type="button"
              className={`atlas-gate atlas-gate-preface${selection.kind === 'bookend' && selection.id === 'preface' ? ' is-active' : ''}${hasSelection && !(selection.kind === 'bookend' && selection.id === 'preface') ? ' is-dim' : ''}`}
              aria-pressed={selection.kind === 'bookend' && selection.id === 'preface'}
              onClick={() => setSelection({ kind: 'bookend', id: 'preface' })}
            >
              <span className="atlas-gate-tag">{COPY.toolsPrefaceTag}</span>
              <span className="atlas-gate-name">{COPY.atlasGatePreface.split(' · ')[1]}</span>
            </button>

            {sectionsSupportedByFoundation().map((group) => {
              const atlas = sectionAtlasOf(group.sectionId);
              if (!atlas) return null;
              const total = atlasToolCount(atlas);
              const done = atlasReadCount(atlas, read);
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              const active = selection.kind === 'section' && selection.id === group.sectionId;
              const linked = linkedSections.has(group.sectionId);
              return (
                <button
                  key={group.sectionId}
                  type="button"
                  className={`atlas-node atlas-node--${group.sectionId}${active ? ' is-active' : ''}${linked ? ' is-linked' : ''}${hasSelection && !active && !linked ? ' is-dim' : ''}`}
                  aria-pressed={active}
                  onClick={() => setSelection({ kind: 'section', id: group.sectionId })}
                >
                  <span className="atlas-node-top">
                    <span className="atlas-node-ord tabular">{group.ordinal}</span>
                    <span className="atlas-node-progress tabular">
                      {done}/{total}
                    </span>
                  </span>
                  <span className="atlas-node-name">{group.name}</span>
                  <span className="atlas-node-meter" style={{ '--atlas-pct': `${pct}%` } as CSSProperties} aria-hidden="true" />
                </button>
              );
            })}

            <div
              className={`atlas-base${selection.kind === 'section' && selection.id === 'worldview' ? ' is-active' : ''}${hasSelection && !(selection.kind === 'section' && selection.id === 'worldview') && selection.kind !== 'stone' ? ' is-dim' : ''}`}
            >
              <button
                type="button"
                className="atlas-base-head"
                aria-pressed={selection.kind === 'section' && selection.id === 'worldview'}
                onClick={() => setSelection({ kind: 'section', id: 'worldview' })}
              >
                <span className="atlas-node-ord tabular">01</span>
                <span className="atlas-base-name">{sectionNameOf('worldview')}</span>
                <span className="atlas-base-caption">{COPY.atlasBaseCaption}</span>
              </button>
              <div className="atlas-stones">
                {FOUNDATION_STONES.map((stone) => (
                  <button
                    key={stone.toolId}
                    type="button"
                    className={`atlas-stone${selection.kind === 'stone' && selection.stoneId === stone.toolId ? ' is-active' : ''}`}
                    aria-pressed={selection.kind === 'stone' && selection.stoneId === stone.toolId}
                    onClick={() => setSelection({ kind: 'stone', stoneId: stone.toolId })}
                  >
                    <span className="atlas-stone-no tabular">{stone.toolId}</span>
                    <span className="atlas-stone-name">{stone.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className={`atlas-gate atlas-gate-epilogue${selection.kind === 'bookend' && selection.id === 'epilogue' ? ' is-active' : ''}${hasSelection && !(selection.kind === 'bookend' && selection.id === 'epilogue') ? ' is-dim' : ''}`}
              aria-pressed={selection.kind === 'bookend' && selection.id === 'epilogue'}
              onClick={() => setSelection({ kind: 'bookend', id: 'epilogue' })}
            >
              <span className="atlas-gate-tag">{COPY.toolsEpilogueTag}</span>
              <span className="atlas-gate-name">{COPY.atlasGateEpilogue.split(' · ')[1]}</span>
            </button>
          </div>

          <div className="atlas-legend" aria-hidden="true">
            <span className="atlas-legend-item"><i className="atlas-legend-line" />{COPY.atlasLegendRelation}</span>
            <span className="atlas-legend-item"><i className="atlas-legend-line is-dashed" />{COPY.atlasLegendSupport}</span>
            <span className="atlas-legend-hint">{COPY.atlasSelectHint}</span>
          </div>

          <ol className="atlas-mobile-list" aria-label={COPY.atlasMobileTitle}>
            <li>
              <button type="button" className="atlas-mobile-item" onClick={() => onOpenBookend('preface')}>
                <span className="atlas-mobile-tag">{COPY.toolsPrefaceTag}</span>
                <span className="atlas-mobile-name">{COPY.atlasGatePreface.split(' · ')[1]}</span>
              </button>
            </li>
            <li>
              <button type="button" className="atlas-mobile-item is-base" onClick={() => onOpenSection('worldview')}>
                <span className="atlas-mobile-ord tabular">01</span>
                <span className="atlas-mobile-name">{sectionNameOf('worldview')}</span>
                <span className="atlas-mobile-meta">{COPY.atlasBaseCaption}</span>
              </button>
              <div className="atlas-mobile-stones">
                {FOUNDATION_STONES.map((stone) => (
                  <button
                    key={stone.toolId}
                    type="button"
                    className="atlas-mobile-stone"
                    onClick={() => onOpenSection('worldview', stone.toolId)}
                  >
                    <span className="tabular">{stone.toolId}</span> {stone.name}
                  </button>
                ))}
              </div>
            </li>
            {sectionsSupportedByFoundation().map((group) => {
              const atlas = sectionAtlasOf(group.sectionId);
              if (!atlas) return null;
              const total = atlasToolCount(atlas);
              const done = atlasReadCount(atlas, read);
              return (
                <li key={group.sectionId}>
                  <button type="button" className="atlas-mobile-item" onClick={() => onOpenSection(group.sectionId)}>
                    <span className="atlas-mobile-ord tabular">{group.ordinal}</span>
                    <span className="atlas-mobile-name">{group.name}</span>
                    <span className="atlas-mobile-meta tabular">
                      {COPY.atlasReadProgressUnit} {done}/{total}
                    </span>
                  </button>
                </li>
              );
            })}
            <li>
              <button type="button" className="atlas-mobile-item" onClick={() => onOpenBookend('epilogue')}>
                <span className="atlas-mobile-tag">{COPY.toolsEpilogueTag}</span>
                <span className="atlas-mobile-name">{COPY.atlasGateEpilogue.split(' · ')[1]}</span>
              </button>
            </li>
          </ol>
        </div>

        <aside className="atlas-side" aria-label={COPY.atlasOverviewKicker}>
          <AtlasSidePanel
            selection={selection}
            read={read}
            nextToolId={next.lead ? next.id : ''}
            nextToolName={next.lead}
            onSelect={(value) => setSelection(value)}
            onOpenSection={onOpenSection}
            onOpenTool={onOpenTool}
            onOpenBookend={onOpenBookend}
          />
        </aside>
      </div>
    </article>
  );
}
