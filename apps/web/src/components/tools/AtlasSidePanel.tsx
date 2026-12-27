/** 九板块总图右栏详情：默认预览、基石、卷首/尾声、01 世界观板块与 02–09 板块的层链 / 托举 / 互接。 */
import { sectionDeepKicker } from '../../design/copy.ts';
import { ATLAS_COPY as COPY, atlasBookendFacts, atlasNextTool, atlasPanelProgress, atlasSectionFacts, atlasWorldviewFacts, sectionAtlasRelationCount } from '../../design/learnAtlasCopy.ts';
import {
  allAtlasSections,
  atlasLayerNames,
  atlasReadCount,
  atlasToolCount,
  bookendLinksOf,
  foundationSupportOf,
  nextUnreadInAtlas,
  sectionConnections,
  sectionsSupportedByFoundation,
  supportersOfStone,
} from '../../domain/tools/atlasGraph.ts';
import { bookendAtlas, type BookendKind } from '../../domain/tools/atlas/bookends.ts';
import { foundationStone, FOUNDATION_STONES } from '../../domain/tools/foundation.ts';
import { sectionAtlasOf } from '../../domain/tools/sectionAtlas.ts';

export type Selection =
  | { kind: 'none' }
  | { kind: 'section'; id: string }
  | { kind: 'stone'; stoneId: string }
  | { kind: 'bookend'; id: BookendKind };

export function AtlasSidePanel({
  selection,
  read,
  nextToolId,
  nextToolName,
  onSelect,
  onOpenSection,
  onOpenTool,
  onOpenBookend,
}: {
  selection: Selection;
  read: readonly string[];
  nextToolId: string;
  nextToolName: string;
  onSelect: (selection: Selection) => void;
  onOpenSection: (sectionId: string, focus?: string | null) => void;
  onOpenTool: (id: string) => void;
  onOpenBookend: (kind: BookendKind, chapterKey?: string | null) => void;
}) {
  if (selection.kind === 'none') {
    return (
      <div className="atlas-side-body">
        <p className="atlas-side-kicker">{COPY.atlasOverviewKicker}</p>
        <h2 className="atlas-side-title">{COPY.atlasPreviewTitle}</h2>
        <p className="atlas-side-desc">{COPY.atlasPreviewBody}</p>
        <button
          type="button"
          className="btn btn-primary btn-sm atlas-side-cta"
          onClick={() => nextToolId && onOpenTool(nextToolId)}
        >
          {atlasNextTool(nextToolName)} →
        </button>
      </div>
    );
  }

  if (selection.kind === 'stone') {
    const stone = foundationStone(selection.stoneId);
    if (!stone) return null;
    const supporters = supportersOfStone(stone.toolId);
    return (
      <div className="atlas-side-body">
        <p className="atlas-side-kicker">{COPY.atlasPanelGrounds} · <span className="tabular">{stone.toolId}</span></p>
        <h2 className="atlas-side-title">{stone.name}</h2>
        <p className="atlas-side-role">{stone.role}</p>
        <p className="atlas-side-desc">{stone.oneLine}</p>
        <div className="atlas-side-block">
          <h3 className="atlas-side-label">{COPY.atlasStoneSupports}</h3>
          <ul className="atlas-side-list">
            {supporters.map((item) => (
              <li key={item.sectionId}>
                <button
                  type="button"
                  className="atlas-side-link"
                  onClick={() => onSelect({ kind: 'section', id: item.sectionId })}
                >
                  <span className="tabular">{item.ordinal}</span> {item.name}
                  <span aria-hidden="true"> →</span>
                </button>
                <p className="atlas-side-reason">{item.reason}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="atlas-side-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenTool(stone.toolId)}>
            {COPY.atlasStoneOpen} · {stone.toolId} {stone.name} →
          </button>
          <button type="button" className="btn btn-line btn-sm" onClick={() => onOpenSection('worldview', stone.toolId)}>
            {COPY.atlasStoneBack}
          </button>
        </div>
      </div>
    );
  }

  if (selection.kind === 'bookend') {
    const atlas = bookendAtlas(selection.id);
    const linked = allAtlasSections();
    return (
      <div className="atlas-side-body">
        <p className="atlas-side-kicker">{selection.id === 'preface' ? COPY.toolsPrefaceTag : COPY.toolsEpilogueTag}</p>
        <h2 className="atlas-side-title">{atlas.title}</h2>
        <p className="atlas-side-desc">{atlas.intro}</p>
        <p className="atlas-side-facts">
          {atlasBookendFacts(selection.id, linked.length)}
        </p>
        <div className="atlas-side-block">
          <h3 className="atlas-side-label">{COPY.atlasBookendLinked}</h3>
          <ul className="atlas-side-list">
            {linked.map((group) => {
              const link = bookendLinksOf(group.sectionId).find((item) => item.kind === selection.id);
              if (!link) return null;
              return (
                <li key={group.sectionId}>
                  <button
                    type="button"
                    className="atlas-side-link"
                    onClick={() => onSelect({ kind: 'section', id: group.sectionId })}
                  >
                    <span className="tabular">{group.ordinal}</span> {group.name}
                    <span aria-hidden="true"> →</span>
                  </button>
                  <p className="atlas-side-reason">{link.reason}</p>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="atlas-side-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenBookend(selection.id)}>
            {COPY.atlasBookendOpen} →
          </button>
          <button type="button" className="btn btn-line btn-sm" onClick={() => onOpenTool(atlas.sourceId)}>
            {COPY.atlasBookendSource} →
          </button>
        </div>
      </div>
    );
  }

  if (selection.id === 'worldview') {
    const atlas = sectionAtlasOf('worldview');
    if (!atlas) return null;
    const groups = sectionsSupportedByFoundation();
    const total = atlasToolCount(atlas);
    const done = atlasReadCount(atlas, read);
    return (
      <div className="atlas-side-body">
        <p className="atlas-side-kicker">{sectionDeepKicker(atlas.ordinal, atlas.name)}</p>
        <h2 className="atlas-side-title">{atlas.name}</h2>
        <p className="atlas-side-desc">{atlas.lead}</p>
        <p className="atlas-side-facts">{atlasWorldviewFacts(FOUNDATION_STONES.length, groups.length)}</p>
        <p className="atlas-side-progress tabular">{atlasPanelProgress(done, total)}</p>
        <div className="atlas-side-block">
          <h3 className="atlas-side-label">{COPY.atlasPanelGrounds}</h3>
          <div className="atlas-chain">
            {FOUNDATION_STONES.map((stone) => (
              <button
                key={stone.toolId}
                type="button"
                className="atlas-chain-chip"
                onClick={() => onSelect({ kind: 'stone', stoneId: stone.toolId })}
              >
                <span className="tabular">{stone.toolId}</span> {stone.name}
              </button>
            ))}
          </div>
        </div>
        <div className="atlas-side-block">
          <h3 className="atlas-side-label">{COPY.atlasStoneSupports}</h3>
          <ul className="atlas-side-list">
            {groups.map((group) => (
              <li key={group.sectionId}>
                <button
                  type="button"
                  className="atlas-side-link"
                  onClick={() => onSelect({ kind: 'section', id: group.sectionId })}
                >
                  <span className="tabular">{group.ordinal}</span> {group.name}
                  <span aria-hidden="true"> →</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="atlas-side-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenSection('worldview')}>
            {COPY.atlasEnterSection} →
          </button>
          <button type="button" className="btn btn-line btn-sm" onClick={() => onOpenTool(nextUnreadInAtlas(atlas, read))}>
            {COPY.atlasReadNext} →
          </button>
        </div>
      </div>
    );
  }

  const atlas = sectionAtlasOf(selection.id);
  if (!atlas) return null;
  const grounds = foundationSupportOf(atlas.sectionId);
  const connections = sectionConnections(atlas.sectionId);
  const counts = { out: connections.length, in: connections.length };
  const total = atlasToolCount(atlas);
  const done = atlasReadCount(atlas, read);
  const layers = atlasLayerNames(atlas);
  const nextId = nextUnreadInAtlas(atlas, read);
  const nextTool = atlas.tools.find((tool) => tool.toolId === nextId);
  return (
    <div className="atlas-side-body">
      <p className="atlas-side-kicker">{sectionDeepKicker(atlas.ordinal, atlas.name)}</p>
      <h2 className="atlas-side-title">{atlas.name}</h2>
      <p className="atlas-side-desc">{atlas.lead}</p>
      <p className="atlas-side-facts">{atlasSectionFacts(grounds.length, counts.out, counts.in)}</p>
      <p className="atlas-side-progress tabular">{atlasPanelProgress(done, total)}</p>

      <div className="atlas-side-block">
        <h3 className="atlas-side-label">{COPY.atlasPanelLayers}</h3>
        <div className="atlas-chain">
          {layers.map((label, index) => (
            <span key={label} className="atlas-chain-step">
              {index > 0 ? <span className="atlas-chain-arrow" aria-hidden="true">→</span> : null}
              <span>{label}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="atlas-side-block">
        <h3 className="atlas-side-label">{COPY.atlasPanelGrounds}</h3>
        <div className="atlas-chain">
          {grounds.map((ground) => (
            <button
              key={ground.stoneId}
              type="button"
              className="atlas-chain-chip"
              onClick={() => onSelect({ kind: 'stone', stoneId: ground.stoneId })}
            >
              <span className="tabular">{ground.stoneId}</span> {ground.stoneName}
            </button>
          ))}
        </div>
      </div>

      <div className="atlas-side-block">
        <div className="atlas-side-block-head">
          <h3 className="atlas-side-label">{COPY.atlasPanelRelations}</h3>
          <span className="atlas-side-count tabular">{sectionAtlasRelationCount(connections.length)}</span>
        </div>
        <ul className="atlas-side-list">
          {connections.map((connection) => {
            const other = sectionAtlasOf(connection.sectionId);
            return (
              <li key={connection.sectionId}>
                <button
                  type="button"
                  className="atlas-side-link"
                  onClick={() => onSelect({ kind: 'section', id: connection.sectionId })}
                >
                  <span className="tabular">{other?.ordinal}</span> {other?.name}
                  <span aria-hidden="true"> ↔</span>
                </button>
                <p className="atlas-side-reason">
                  <span className="atlas-side-dir">{COPY.sectionAtlasWiringOut}</span>
                  {connection.outReason}
                </p>
                <p className="atlas-side-reason">
                  <span className="atlas-side-dir">{COPY.sectionAtlasWiringIn}</span>
                  {connection.inReason}
                </p>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="atlas-side-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenSection(atlas.sectionId)}>
          {COPY.atlasEnterSection} →
        </button>
        <button
          type="button"
          className="btn btn-line btn-sm"
          onClick={() => nextTool && onOpenTool(nextTool.toolId)}
        >
          {nextTool ? atlasNextTool(nextTool.name) : COPY.atlasReadNext} →
        </button>
      </div>
    </div>
  );
}