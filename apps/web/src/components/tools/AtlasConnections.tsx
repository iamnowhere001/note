/** 板块脉络的「接线」tab：01 显示托举的八个板块；02–09 显示踩到的基石、互接板块与两篇书挡。
 *  所有关系从 atlasGraph / bookends 单一事实来源读取，不在组件里重复维护理由。 */
import { ATLAS_COPY as COPY, sectionAtlasRelationCount } from '../../design/learnAtlasCopy.ts';
import {
  bookendLinksOf,
  foundationSupportOf,
  sectionConnections,
  sectionsSupportedByFoundation,
} from '../../domain/tools/atlasGraph.ts';
import type { BookendKind } from '../../domain/tools/atlas/bookends.ts';
import { sectionAtlasOf } from '../../domain/tools/sectionAtlas.ts';

interface Props {
  sectionId: string;
  onOpenSection: (sectionId: string, focus?: string | null) => void;
  onOpenTool: (id: string) => void;
  onOpenBookend: (kind: BookendKind, chapterKey?: string | null) => void;
}

export function AtlasConnections({ sectionId, onOpenSection, onOpenTool, onOpenBookend }: Props) {
  const bookends = bookendLinksOf(sectionId);
  return (
    <div className="sa-wiring">
      {sectionId === 'worldview' ? <WorldviewSupports onOpenSection={onOpenSection} onOpenTool={onOpenTool} /> : (
        <GroundList sectionId={sectionId} onOpenSection={onOpenSection} />
      )}
      {sectionId !== 'worldview' ? <RelationList sectionId={sectionId} onOpenSection={onOpenSection} /> : null}
      <section className="sa-wire-block" aria-labelledby="sa-bookends-title">
        <h3 id="sa-bookends-title" className="sa-wire-title">{COPY.sectionAtlasWiringBookendsTitle}</h3>
        <p className="sa-wire-sub">{COPY.sectionAtlasWiringBookendsSub}</p>
        <ul className="sa-wire-list">
          {bookends.map((link) => (
            <li key={link.kind} className="sa-wire-row sa-wire-bookend">
              <button
                type="button"
                className="fd-chip sa-wire-target"
                onClick={() => onOpenBookend(link.kind, link.chapterKey)}
              >
                <span>{link.kind === 'preface' ? COPY.toolsPrefaceTag : COPY.toolsEpilogueTag}</span>
                <span aria-hidden="true">→</span>
              </button>
              <p className="sa-wire-reason">{link.reason}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function WorldviewSupports({
  onOpenSection,
  onOpenTool,
}: Pick<Props, 'onOpenSection' | 'onOpenTool'>) {
  const groups = sectionsSupportedByFoundation();
  return (
    <section className="sa-wire-block" aria-labelledby="sa-supports-title">
      <h3 id="sa-supports-title" className="sa-wire-title">{COPY.sectionAtlasWiringSupportsTitle}</h3>
      <p className="sa-wire-sub">{COPY.sectionAtlasWiringSupportsSub}</p>
      <ul className="sa-wire-list">
        {groups.map((group) => (
          <li key={group.sectionId} className="sa-wire-item">
            <button
              type="button"
              className="sa-wire-target sa-wire-section"
              onClick={() => onOpenSection(group.sectionId)}
            >
              <span className="sa-wire-no tabular">{group.ordinal}</span>
              <span className="sa-wire-name">{group.name}</span>
              <span aria-hidden="true">→</span>
            </button>
            <ul className="sa-wire-stones">
              {group.stones.map((stone) => (
                <li key={stone.stoneId} className="sa-wire-stone">
                  <button
                    type="button"
                    className="fd-chip sa-wire-stone-chip"
                    onClick={() => onOpenTool(stone.stoneId)}
                  >
                    {stone.stoneId} {stone.stoneName}
                  </button>
                  <p className="sa-wire-reason">{stone.reason}</p>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

function GroundList({
  sectionId,
  onOpenSection,
}: Pick<Props, 'sectionId' | 'onOpenSection'>) {
  const grounds = foundationSupportOf(sectionId);
  return (
    <section className="sa-wire-block" aria-labelledby="sa-grounds-title">
      <h3 id="sa-grounds-title" className="sa-wire-title">{COPY.sectionAtlasWiringGroundsTitle}</h3>
      <p className="sa-wire-sub">{COPY.sectionAtlasWiringGroundsSub}</p>
      <ul className="sa-wire-list">
        {grounds.map((ground) => (
          <li key={ground.stoneId} className="sa-wire-row">
            <button
              type="button"
              className="fd-chip sa-wire-target"
              onClick={() => onOpenSection('worldview', ground.stoneId)}
            >
              <span className="tabular">{ground.stoneId}</span>
              <span>{ground.stoneName}</span>
            </button>
            <p className="sa-wire-reason">{ground.reason}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RelationList({
  sectionId,
  onOpenSection,
}: Pick<Props, 'sectionId' | 'onOpenSection'>) {
  const connections = sectionConnections(sectionId);
  return (
    <section className="sa-wire-block" aria-labelledby="sa-relations-title">
      <div className="sa-wire-heading">
        <h3 id="sa-relations-title" className="sa-wire-title">{COPY.sectionAtlasWiringRelationsTitle}</h3>
        <span className="sa-wire-count tabular">{sectionAtlasRelationCount(connections.length)}</span>
      </div>
      <p className="sa-wire-sub">{COPY.sectionAtlasWiringRelationsSub}</p>
      <ul className="sa-wire-list">
        {connections.map((connection) => (
          <li key={connection.sectionId} className="sa-wire-item sa-relation-item">
            <button
              type="button"
              className="sa-wire-target sa-wire-section"
              onClick={() => onOpenSection(connection.sectionId)}
            >
              <span className="sa-wire-no tabular">{sectionAtlasOf(connection.sectionId)?.ordinal}</span>
              <span className="sa-wire-name">{sectionAtlasOf(connection.sectionId)?.name}</span>
              <span className="sa-wire-dir" aria-hidden="true">↔</span>
            </button>
            <dl className="sa-relation-reasons">
              <div className="sa-relation-line">
                <dt>{COPY.sectionAtlasWiringOut}</dt>
                <dd>{connection.outReason}</dd>
              </div>
              <div className="sa-relation-line">
                <dt>{COPY.sectionAtlasWiringIn}</dt>
                <dd>{connection.inReason}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}