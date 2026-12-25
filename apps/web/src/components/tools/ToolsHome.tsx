/** 思维工具首页（参考知识库首页「一页纸」设计）：刊头 + 可折叠的 9 个板块目录 + 卷首/尾声 + 子类目
 *  （学习教育下「学习 · 九讲」、01「基本世界观 · 地基」、02–09 各板块「深读」）。 */
import { useState } from 'react';
import { COPY, sectionDeepTitle, toolsGroupCount, toolsStats } from '../../design/copy.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import { readToolsCollapsed, writeToolsCollapsed } from '../../domain/tools/prefs.ts';
import { sectionAtlasOf } from '../../domain/tools/sectionAtlas.ts';
import { epilogueRef, nextToolToRead, prefaceRef, toolReadCount, toolTotals } from '../../domain/tools/tools.ts';
import type { ToolsCatalog } from '../../domain/tools/types.ts';
import { IconChevron, IconInfo, IconLearn, IconShuffle } from '../icons/Icon.tsx';
import { DeepSubcategory, FoundationSubcategory, NineSubcategory, SubcatToggle, ToolRow } from './ToolsSubcats.tsx';

interface Props {
  catalog: ToolsCatalog;
  progress: LearnProgress;
  onOpenTool: (id: string) => void;
  onOpenLesson: (id: string) => void;
  onOpenNineMap: () => void;
  onOpenFoundation: (focus?: string) => void;
  onOpenAtlas: (sectionId: string, focus?: string) => void;
  onRandom: () => void;
}

export function ToolsHome({
  catalog,
  progress,
  onOpenTool,
  onOpenLesson,
  onOpenNineMap,
  onOpenFoundation,
  onOpenAtlas,
  onRandom,
}: Props) {
  const totals = toolTotals(catalog);
  const readCount = toolReadCount(catalog, progress.read);
  const next = nextToolToRead(catalog, progress.read);
  const [infoOpen, setInfoOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(readToolsCollapsed()));
  const [nineOpen, setNineOpen] = useState(true);
  const [foundationOpen, setFoundationOpen] = useState(true);
  const [deepOpen, setDeepOpen] = useState<Set<string>>(() => new Set());

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const nextSet = new Set(prev);
      if (nextSet.has(id)) nextSet.delete(id);
      else nextSet.add(id);
      writeToolsCollapsed([...nextSet]);
      return nextSet;
    });
  };

  const toggleDeep = (sectionId: string) => {
    setDeepOpen((prev) => {
      const nextSet = new Set(prev);
      if (nextSet.has(sectionId)) nextSet.delete(sectionId);
      else nextSet.add(sectionId);
      return nextSet;
    });
  };

  const preface = prefaceRef(catalog);
  const epilogue = epilogueRef(catalog);

  return (
    <div className="learn-page tools-page">
      <article className="tools-sheet">
        <header className="tools-home-head">
          <span className="tools-home-icon" aria-hidden="true">
            <IconLearn size={26} />
          </span>
          <div className="tools-home-title-wrap">
            <h1 className="tools-home-title">{COPY.toolsTitle}</h1>
            <span
              className="tools-stats-wrap"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setInfoOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && infoOpen) {
                  e.preventDefault();
                  setInfoOpen(false);
                }
              }}
            >
              <p className="tools-home-stats tabular">{toolsStats(totals.sections, totals.tools, readCount)}</p>
              <button
                type="button"
                className="tools-info-btn"
                aria-label={COPY.toolsStatsInfoLabel}
                aria-expanded={infoOpen}
                aria-describedby={infoOpen ? 'tools-stats-info' : undefined}
                onClick={() => setInfoOpen((v) => !v)}
              >
                <IconInfo size={13} />
              </button>
              {infoOpen ? (
                <span role="tooltip" id="tools-stats-info" className="tools-info-pop">
                  {COPY.toolsStatsInfo}
                </span>
              ) : null}
            </span>
            <p className="tools-home-desc">{COPY.toolsDesc}</p>
          </div>
          <div className="tools-home-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenTool(next.id)}>
              {COPY.toolsContinue} · {next.lead}
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={onRandom}>
              <IconShuffle size={14} />
              {COPY.toolsRandom}
            </button>
          </div>
        </header>

        <section className="tools-dir" aria-label={COPY.toolsSectionAria}>
          <ol className="tools-groups">
            <li className="tools-group tools-group-bookend">
              <ul className="tools-rows">
                <ToolRow tool={preface} label={COPY.toolsPrefaceTag} onOpen={onOpenTool} />
              </ul>
            </li>
            {catalog.sections.map((section) => {
              const open = !collapsed.has(section.id);
              const eleven = section.id === 'learning';
              const worldview = section.id === 'worldview';
              const atlas = sectionAtlasOf(section.id);
              return (
                <li key={section.id} className="tools-group">
                  <button
                    type="button"
                    className="tools-group-head"
                    aria-expanded={open}
                    onClick={() => toggle(section.id)}
                  >
                    <span className="tools-group-ord tabular">{section.ordinal}</span>
                    <span className="tools-group-name">{section.name}</span>
                    <span className="tools-group-count tabular">{toolsGroupCount(section.tools.length)}</span>
                    <IconChevron size={14} className={`tools-group-chevron${open ? ' is-open' : ''}`} />
                  </button>
                  <p className="tools-group-blurb">{section.blurb}</p>
                  {open ? (
                    <ul className="tools-rows">
                      {section.tools.map((tool) => (
                        <ToolRow
                          key={tool.id}
                          tool={{ id: tool.id, title: tool.title, minutes: tool.minutes }}
                          no={tool.no}
                          read={progress.read.includes(tool.id)}
                          onOpen={onOpenTool}
                        />
                      ))}
                      {(section.extras ?? []).map((extra) => (
                        <ToolRow
                          key={extra.id}
                          tool={{ id: extra.id, title: extra.title, minutes: extra.minutes }}
                          no={null}
                          muted
                          onOpen={onOpenTool}
                        />
                      ))}
                      {worldview ? (
                        <>
                          <SubcatToggle
                            open={foundationOpen}
                            tag={COPY.foundationTag}
                            title={COPY.foundationTitle}
                            desc={COPY.foundationDesc}
                            onToggle={() => setFoundationOpen((v) => !v)}
                          />
                          {foundationOpen ? <FoundationSubcategory onOpenFoundation={onOpenFoundation} /> : null}
                        </>
                      ) : null}
                      {eleven ? (
                        <>
                          <SubcatToggle
                            open={nineOpen}
                            tag={COPY.toolsNineTag}
                            title={COPY.toolsNineTitle}
                            desc={COPY.toolsNineDesc}
                            onToggle={() => setNineOpen((v) => !v)}
                          />
                          {nineOpen ? (
                            <NineSubcategory
                              progress={progress}
                              onOpenLesson={onOpenLesson}
                              onOpenNineMap={onOpenNineMap}
                            />
                          ) : null}
                        </>
                      ) : null}
                      {atlas ? (
                        <>
                          <SubcatToggle
                            open={deepOpen.has(section.id)}
                            tag={COPY.sectionDeepTag}
                            title={sectionDeepTitle(section.name)}
                            desc={COPY.sectionDeepDesc}
                            onToggle={() => toggleDeep(section.id)}
                          />
                          {deepOpen.has(section.id) ? (
                            <DeepSubcategory sectionId={section.id} onOpenAtlas={onOpenAtlas} />
                          ) : null}
                        </>
                      ) : null}
                    </ul>
                  ) : null}
                </li>
              );
            })}
            <li className="tools-group tools-group-bookend">
              <ul className="tools-rows">
                <ToolRow tool={epilogue} label={COPY.toolsEpilogueTag} onOpen={onOpenTool} />
              </ul>
            </li>
          </ol>
        </section>
      </article>
    </div>
  );
}
