/** 板块脉络页（01–09 统一）：左栏 sticky 图谱（骨架 / 接线），右栏当前节点读法；移动端横向层条 + 单列。
 *  关系与托举来自 atlasGraph；01 由 foundation.ts 派生，不再有单独的地基页。 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { sectionDeepCount, sectionDeepKicker, sectionDeepLayerNo } from '../../design/copy.ts';
import { ATLAS_COPY as COPY, sectionAtlasReadProgress } from '../../design/learnAtlasCopy.ts';
import {
  findToolContext,
  layerName,
  nextUnreadInAtlas,
} from '../../domain/tools/atlasGraph.ts';
import type { BookendKind } from '../../domain/tools/atlas/bookends.ts';
import {
  atlasTool,
  sectionAtlasHash,
  sectionAtlasOf,
  type AtlasTool,
  type SectionAtlas as SectionAtlasData,
} from '../../domain/tools/sectionAtlas.ts';
import { IconArrowLeft, IconCheck } from '../icons/Icon.tsx';
import { AtlasConnections } from './AtlasConnections.tsx';
import { LayerOverview, ToolReading } from './SectionAtlasReading.tsx';

interface Props {
  sectionId: string;
  focus: string | null;
  read: readonly string[];
  onOpenTool: (id: string) => void;
  onOpenSection: (sectionId: string, focus?: string | null) => void;
  onOpenBookend: (kind: BookendKind, chapterKey?: string | null) => void;
  onOpenOverview: (sectionId?: string | null) => void;
  onOpenHome: () => void;
}

type Tab = 'skeleton' | 'wiring';

function initialToolId(atlas: SectionAtlasData, focus: string | null, read: readonly string[]): string {
  if (focus && atlasTool(atlas.sectionId, focus)) return focus;
  const ordered = atlas.groups.flatMap((group) => group.toolIds);
  const unread = nextUnreadInAtlas(atlas, read);
  if (unread && !read.includes(unread)) return unread;
  return ordered[ordered.length - 1] ?? atlas.tools[0]?.toolId ?? '';
}

export function SectionAtlas({
  sectionId,
  focus,
  read,
  onOpenTool,
  onOpenSection,
  onOpenBookend,
  onOpenOverview,
  onOpenHome,
}: Props) {
  const atlas = sectionAtlasOf(sectionId);
  const orderedIds = useMemo(
    () => (atlas ? atlas.groups.flatMap((group) => group.toolIds) : []),
    [atlas],
  );
  const [tab, setTab] = useState<Tab>('skeleton');
  const [selectedId, setSelectedId] = useState(() =>
    atlas ? initialToolId(atlas, focus, read) : '',
  );
  const [selectedLayer, setSelectedLayer] = useState<string | null>(null);
  const readRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!atlas) return;
    setSelectedId(initialToolId(atlas, focus, read));
    setSelectedLayer(null);
    setTab('skeleton');
    // 只在切换板块 / 深链 focus 改变时重置；read 变化不打断当前浏览
  }, [atlas?.sectionId, focus]);

  if (!atlas) return null;

  const orderedTools = orderedIds
    .map((id) => atlas.tools.find((tool) => tool.toolId === id))
    .filter((tool): tool is AtlasTool => Boolean(tool));
  const readCount = orderedIds.filter((id) => read.includes(id)).length;
  const currentIndex = orderedIds.indexOf(selectedId);
  const prevId = currentIndex > 0 ? (orderedIds[currentIndex - 1] ?? null) : null;
  const nextId = currentIndex >= 0 && currentIndex < orderedIds.length - 1 ? (orderedIds[currentIndex + 1] ?? null) : null;
  const context = selectedLayer ? null : findToolContext(atlas.sectionId, selectedId);
  const tool = selectedLayer ? null : atlas.tools.find((item) => item.toolId === selectedId) ?? null;
  const layerIndex = selectedLayer ? atlas.groups.findIndex((group) => group.key === selectedLayer) : -1;
  const layerGroup = layerIndex >= 0 ? (atlas.groups[layerIndex] ?? null) : null;

  const selectTool = (toolId: string, options?: { scrollRead?: boolean }) => {
    setSelectedId(toolId);
    setSelectedLayer(null);
    setTab('skeleton');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', sectionAtlasHash(atlas.sectionId, toolId));
    }
    if (options?.scrollRead && typeof window !== 'undefined' && window.matchMedia('(max-width: 64em)').matches) {
      readRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    requestAnimationFrame(() => {
      document.getElementById(`sa-node-${toolId}`)?.scrollIntoView({ block: 'nearest' });
    });
  };

  const selectLayer = (groupKey: string) => {
    setSelectedLayer(groupKey);
    setTab('skeleton');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', sectionAtlasHash(atlas.sectionId));
    }
  };

  const jumpToQuestion = (toolId: string) => selectTool(toolId, { scrollRead: true });

  return (
    <article className="learn-page tools-page sa-page">
      <div className="sa-topbar">
        <button type="button" className="btn-text btn-sm learn-back sa-back" onClick={() => onOpenOverview(atlas.sectionId)}>
          <IconArrowLeft size={14} />
          {COPY.sectionAtlasBackOverview}
        </button>
        <button type="button" className="btn-text btn-sm sa-crumb-home" onClick={onOpenHome}>
          {COPY.toolsTitle}
        </button>
      </div>

      <header className="sa-cover">
        <p className="fd-kicker">{sectionDeepKicker(atlas.ordinal, atlas.name)}</p>
        <h1 className="sa-title">{atlas.title}</h1>
        <p className="sa-lead">{atlas.lead}</p>
        <blockquote className="sa-quote">
          <p>{atlas.thesis}</p>
          <cite>{atlas.thesisNote}</cite>
        </blockquote>
        <div className="sa-cover-meta">
          <span className="sa-count">{sectionDeepCount(orderedTools.length)}</span>
          <span className="sa-progress tabular">{sectionAtlasReadProgress(readCount, orderedTools.length)}</span>
        </div>
      </header>

      <div className="sa-spread">
        <aside className="sa-panel" aria-label={COPY.sectionDeepSkeletonLabel}>
          <div className="sa-tabs" role="tablist" aria-label={COPY.sectionAtlasTabsAria}>
            <button
              type="button"
              role="tab"
              id="sa-tab-skeleton"
              className={`sa-tab${tab === 'skeleton' ? ' is-active' : ''}`}
              aria-selected={tab === 'skeleton'}
              aria-controls="sa-panel-skeleton"
              onClick={() => setTab('skeleton')}
            >
              {COPY.sectionAtlasTabSkeleton}
            </button>
            <button
              type="button"
              role="tab"
              id="sa-tab-wiring"
              className={`sa-tab${tab === 'wiring' ? ' is-active' : ''}`}
              aria-selected={tab === 'wiring'}
              aria-controls="sa-panel-wiring"
              onClick={() => setTab('wiring')}
            >
              {COPY.sectionAtlasTabWiring}
              <span className="sa-tab-count tabular">{atlas.groups.length}</span>
            </button>
          </div>

          <div className="sa-mobile-bar" aria-label={COPY.sectionAtlasMobileLayers}>
            <div className="sa-mobile-layers">
              {atlas.groups.map((group, index) => (
                <button
                  key={group.key}
                  type="button"
                  className={`sa-mobile-layer${selectedLayer === group.key ? ' is-active' : ''}`}
                  aria-pressed={selectedLayer === group.key}
                  onClick={() => selectLayer(group.key)}
                >
                  <span className="tabular">{sectionDeepLayerNo(index)}</span>
                  <span>{layerName(group.label)}</span>
                </button>
              ))}
            </div>
            <div className="sa-mobile-pager">
              <button
                type="button"
                className="sa-mobile-pager-btn"
                disabled={!prevId}
                onClick={() => prevId && selectTool(prevId)}
              >
                ← {COPY.sectionAtlasPrev}
              </button>
              <button
                type="button"
                className="sa-mobile-pager-btn"
                disabled={!nextId}
                onClick={() => nextId && selectTool(nextId)}
              >
                {COPY.sectionAtlasNext} →
              </button>
            </div>
          </div>

          <div
            id="sa-panel-skeleton"
            className="sa-panel-body sa-skeleton"
            role="tabpanel"
            aria-labelledby="sa-tab-skeleton"
            hidden={tab !== 'skeleton'}
          >
              {atlas.groups.map((group, groupIndex) => (
                <section key={group.key} className="sa-group">
                  <button
                    type="button"
                    className={`sa-layer-head${selectedLayer === group.key ? ' is-active' : ''}`}
                    aria-pressed={selectedLayer === group.key}
                    onClick={() => selectLayer(group.key)}
                  >
                    <span className="sa-layer-no">{sectionDeepLayerNo(groupIndex)}</span>
                    <span className="sa-layer-label">{group.label}</span>
                    <span className="sa-layer-count tabular">
                      {group.toolIds.filter((id) => read.includes(id)).length}/{group.toolIds.length}
                    </span>
                  </button>
                  <ul className="sa-nodes">
                    {group.toolIds.map((toolId) => {
                      const node = atlas.tools.find((item) => item.toolId === toolId);
                      if (!node) return null;
                      const active = !selectedLayer && selectedId === toolId;
                      return (
                        <li key={toolId}>
                          <button
                            type="button"
                            id={`sa-node-${toolId}`}
                            className={`sa-node${active ? ' is-active' : ''}${read.includes(toolId) ? ' is-read' : ''}`}
                            aria-current={active ? 'step' : undefined}
                            onClick={() => selectTool(toolId)}
                          >
                            <span className="sa-node-no tabular">{toolId}</span>
                            <span className="sa-node-copy">
                              <span className="sa-node-name">{node.name}</span>
                              <span className="sa-node-role">{node.role}</span>
                            </span>
                            {read.includes(toolId) ? <IconCheck size={12} className="sa-node-check" /> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {group.handoff ? (
                    <p className="sa-handoff">
                      <span className="sa-handoff-label">{COPY.sectionAtlasNextLabel}</span>
                      {group.handoff}
                    </p>
                  ) : null}
                </section>
              ))}
          </div>
          <div
            id="sa-panel-wiring"
            className="sa-panel-body sa-panel-wiring"
            role="tabpanel"
            aria-labelledby="sa-tab-wiring"
            hidden={tab !== 'wiring'}
          >
            <AtlasConnections
              sectionId={atlas.sectionId}
              onOpenSection={onOpenSection}
              onOpenTool={onOpenTool}
              onOpenBookend={onOpenBookend}
            />
          </div>
        </aside>

        <section ref={readRef} className="sa-read" aria-label={COPY.sectionAtlasReadingLabel}>
          {selectedLayer && layerGroup ? (
            <LayerOverview
              atlas={atlas}
              group={layerGroup}
              index={layerIndex}
              read={read}
              onSelectTool={(toolId) => selectTool(toolId)}
            />
          ) : tool && context ? (
            <ToolReading
              atlas={atlas}
              tool={tool}
              group={context.group}
              groupIndex={context.groupIndex}
              indexInGroup={context.indexInGroup}
              read={read.includes(tool.toolId)}
              hasPrev={Boolean(prevId)}
              hasNext={Boolean(nextId)}
              onPrev={() => prevId && selectTool(prevId)}
              onNext={() => nextId && selectTool(nextId)}
              onOpenTool={onOpenTool}
              onOpenNextLayer={() => {
                const nextGroup = atlas.groups[context.groupIndex + 1];
                if (nextGroup) selectLayer(nextGroup.key);
              }}
            />
          ) : null}
        </section>
      </div>

      <section className="sa-questions" aria-labelledby="sa-questions-title">
        <div className="sa-section-head">
          <h2 id="sa-questions-title">{COPY.sectionDeepQuestionsTitle}</h2>
          <p>{COPY.sectionDeepQuestionsSub}</p>
        </div>
        <ul className="sa-question-list">
          {atlas.questions.map((toolId) => {
            const item = atlas.tools.find((entry) => entry.toolId === toolId);
            if (!item) return null;
            return (
              <li key={toolId}>
                <button type="button" className="fd-q sa-question" onClick={() => jumpToQuestion(toolId)}>
                  <span className="sa-question-text">{item.question}</span>
                  <span className="sa-question-no tabular">{toolId}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <footer className="sa-close">{atlas.close}</footer>
    </article>
  );
}
