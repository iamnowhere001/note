/** 板块脉络右栏：当前节点的读法卡与层概览卡（从 SectionAtlas 拆出，保持单文件在 400 行内）。 */
import { sectionDeepLayerNo } from '../../design/copy.ts';
import { ATLAS_COPY as COPY } from '../../design/learnAtlasCopy.ts';
import { layerName } from '../../domain/tools/atlasGraph.ts';
import type { AtlasGroup, AtlasTool } from '../../domain/tools/sectionAtlas.ts';
import type { SectionAtlas as SectionAtlasData } from '../../domain/tools/sectionAtlas.ts';
import { IconCheck } from '../icons/Icon.tsx';

export function LayerOverview({
  atlas,
  group,
  index,
  read,
  onSelectTool,
}: {
  atlas: SectionAtlasData;
  group: AtlasGroup;
  index: number;
  read: readonly string[];
  onSelectTool: (toolId: string) => void;
}) {
  const nextGroup = atlas.groups[index + 1] ?? null;
  return (
    <div className="sa-card sa-layer-overview" id={`sa-layer-${group.key}`}>
      <p className="sa-card-kicker">{sectionDeepLayerNo(index)}</p>
      <h2 className="sa-layer-title">{group.label}</h2>
      <p className="sa-layer-desc">{group.hint}</p>
      <ul className="sa-layer-tools">
        {group.toolIds.map((toolId) => {
          const item = atlas.tools.find((entry) => entry.toolId === toolId);
          if (!item) return null;
          return (
            <li key={toolId}>
              <button type="button" className="sa-layer-tool" onClick={() => onSelectTool(toolId)}>
                <span className="sa-node-no tabular">{toolId}</span>
                <span className="sa-layer-tool-copy">
                  <span className="sa-layer-tool-name">
                    {item.name}
                    {read.includes(toolId) ? <IconCheck size={12} className="sa-node-check" /> : null}
                  </span>
                  <span className="sa-layer-tool-q">{item.question}</span>
                </span>
                <span className="sa-layer-tool-role">{item.role}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="sa-next">
        <span className="sa-next-label">{COPY.sectionAtlasNextLabel}</span>
        <p>{group.handoff ?? COPY.sectionAtlasNextEnd}</p>
        {nextGroup ? (
          <button type="button" className="sa-next-layer" onClick={() => onSelectTool(nextGroup.toolIds[0] ?? '')}>
            {sectionDeepLayerNo(index + 1)} · {layerName(nextGroup.label)} →
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function ToolReading({
  atlas,
  tool,
  group,
  groupIndex,
  indexInGroup,
  read,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onOpenTool,
  onOpenNextLayer,
}: {
  atlas: SectionAtlasData;
  tool: AtlasTool;
  group: AtlasGroup;
  groupIndex: number;
  indexInGroup: number;
  read: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onOpenTool: (id: string) => void;
  onOpenNextLayer: () => void;
}) {
  const hasNextLayer = groupIndex < atlas.groups.length - 1;
  return (
    <div className="sa-card" id={`sa-card-${tool.toolId}`}>
      <header className="sa-card-head">
        <div className="sa-card-heading">
          <p className="sa-card-kicker">
            <span>{layerName(group.label)}</span>
            <span className="sa-dot" aria-hidden="true">·</span>
            <span className="tabular">
              {indexInGroup + 1} / {group.toolIds.length}
            </span>
          </p>
          <h2 className="sa-card-name">
            <span className="sa-card-no tabular">{tool.toolId}</span>
            {tool.name}
          </h2>
          <p className="sa-card-role">{tool.role}</p>
        </div>
        {read ? (
          <span className="sa-read-mark">
            <IconCheck size={12} />
            <span className="sr-only">{COPY.learnReadDone}</span>
          </span>
        ) : null}
      </header>

      <div className="sa-question-block">
        <span className="sa-field-label">{COPY.sectionAtlasReadLabel}</span>
        <p className="sa-question-main">{tool.question}</p>
      </div>
      <p className="sa-oneline">{tool.oneLine}</p>
      {tool.overturns ? (
        <div className="sa-overturns">
          <h3 className="sa-field-label">{COPY.sectionAtlasOverturnsLabel}</h3>
          <p>{tool.overturns}</p>
        </div>
      ) : null}
      <div className="sa-reading">
        {tool.reading.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
      <div className="sa-facts">
        <div className="sa-fact">
          <h3 className="sa-field-label">{COPY.sectionAtlasMisreadLabel}</h3>
          <p>{tool.misread}</p>
        </div>
        <div className="sa-fact">
          <h3 className="sa-field-label">{COPY.sectionAtlasLeverLabel}</h3>
          <p>{tool.lever}</p>
        </div>
      </div>
      <div className="sa-ask">
        <h3 className="sa-field-label">{COPY.sectionAtlasAskLabel}</h3>
        <p>{tool.ask}</p>
      </div>
      <div className="sa-next">
        <span className="sa-next-label">{COPY.sectionAtlasNextLabel}</span>
        <p>{group.handoff ?? COPY.sectionAtlasNextEnd}</p>
        {hasNextLayer ? (
          <button type="button" className="sa-next-layer" onClick={onOpenNextLayer}>
            {sectionDeepLayerNo(groupIndex + 1)} · {layerName(atlas.groups[groupIndex + 1]!.label)} →
          </button>
        ) : null}
      </div>
      <div className="sa-actions">
        <button type="button" className="btn btn-primary btn-sm sa-open-tool" onClick={() => onOpenTool(tool.toolId)}>
          {COPY.sectionAtlasToOriginal} · {tool.toolId} {tool.name} →
        </button>
        <div className="sa-pager">
          <button type="button" className="btn btn-line btn-sm" disabled={!hasPrev} onClick={onPrev}>
            ← {COPY.sectionAtlasPrev}
          </button>
          <button type="button" className="btn btn-line btn-sm" disabled={!hasNext} onClick={onNext}>
            {COPY.sectionAtlasNext} →
          </button>
        </div>
      </div>
    </div>
  );
}