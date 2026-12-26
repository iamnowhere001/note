/** 02–09 板块深读页：板块骨架（分层石板）+ 按层折叠的讲次读法 + 地基接线 + 板块互接 + 板块自检。
 *  路由 `#/learn/deep/<sectionId>`（全部收起）/ `#/learn/deep/<sectionId>/<toolId>`（定位并展开那一讲）；
 *  视觉沿用地基页的深层阅读语言（fd-*），本页自己的骨架与接线样式在 styles/section-atlas.css。 */
import { useEffect, useRef, useState } from 'react';
import {
  COPY,
  foundationReadLabel,
  sectionDeepKicker,
  sectionDeepLayerNo,
  sectionDeepTitle,
} from '../../design/copy.ts';
import { foundationStone } from '../../domain/tools/foundation.ts';
import { sectionAtlasOf, type AtlasTool, type SectionAtlas } from '../../domain/tools/sectionAtlas.ts';
import { IconArrowLeft, IconCheck, IconChevron } from '../icons/Icon.tsx';
import { BackTop } from '../shell/BackTop.tsx';

interface Props {
  sectionId: string;
  /** 从路由带入并展开的讲次 id（如 '009'）；null 表示全部收起 */
  focus: string | null;
  /** 已读讲次（与首页 / 阅读页共用本机进度，M108-01 联动已读标记） */
  read: readonly string[];
  onOpenTool: (id: string) => void;
  onOpenFoundation: (stoneId: string) => void;
  onOpenSection: (sectionId: string, focus?: string) => void;
  onBack: () => void;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function SectionAtlas({ sectionId, focus, read, onOpenTool, onOpenFoundation, onOpenSection, onBack }: Props) {
  const atlas = sectionAtlasOf(sectionId);
  const [expanded, setExpanded] = useState<string | null>(focus);
  const cardEls = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    if (!focus) return;
    setExpanded(focus);
    const frame = requestAnimationFrame(() => {
      cardEls.current.get(focus)?.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus, sectionId]);

  if (!atlas) return null;
  const byId = new Map(atlas.tools.map((tool) => [tool.toolId, tool]));
  const groups = atlas.groups.map((group) => ({
    group,
    tools: group.toolIds.map((id) => byId.get(id)).filter((tool): tool is AtlasTool => Boolean(tool)),
  }));
  const questionTools = atlas.questions
    .map((id) => byId.get(id))
    .filter((tool): tool is AtlasTool => Boolean(tool));

  const scrollToCard = (toolId: string) => {
    cardEls.current.get(toolId)?.scrollIntoView({
      block: 'start',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  };

  const openToolCard = (toolId: string) => {
    setExpanded(toolId);
    requestAnimationFrame(() => scrollToCard(toolId));
  };

  return (
    <div className="learn-page tools-page">
      <article className="tools-sheet fd-sheet" aria-labelledby="sa-title">
        <div className="learn-lesson-top">
          <button type="button" className="btn-text btn-sm learn-back" onClick={onBack}>
            <IconArrowLeft size={14} />
            {COPY.toolsBackHome}
          </button>
        </div>

        <header className="fd-cover">
          <p className="fd-kicker">{sectionDeepKicker(atlas.ordinal, atlas.name)}</p>
          <h1 id="sa-title" className="fd-title">
            {atlas.title}
          </h1>
          <p className="fd-lead">{atlas.lead}</p>
          <blockquote className="fd-quote">
            <p>{atlas.thesis}</p>
            <cite>{atlas.thesisNote}</cite>
          </blockquote>
        </header>

        <Skeleton atlas={atlas} read={read} onPick={openToolCard} />
        <p className="fd-blueprint-caption">{COPY.sectionDeepSkeletonCaption}</p>

        <div className="sa-reading" aria-label={COPY.sectionDeepReadingLabel}>
          {groups.map(({ group, tools }, groupIndex) => (
            <section key={group.key} className="sa-layer-group" aria-labelledby={`sa-group-${group.key}`}>
              <header className="sa-group-head">
                <p className="sa-group-no tabular">{sectionDeepLayerNo(groupIndex)}</p>
                <h2 id={`sa-group-${group.key}`} className="sa-group-label">
                  {group.label}
                </h2>
                <p className="sa-group-hint">{group.hint}</p>
              </header>
              <div className="fd-stones">
                {tools.map((tool) => (
                  <ToolCard
                    key={tool.toolId}
                    tool={tool}
                    open={expanded === tool.toolId}
                    done={read.includes(tool.toolId)}
                    onToggle={() => setExpanded((current) => (current === tool.toolId ? null : tool.toolId))}
                    onOpenTool={onOpenTool}
                    register={(el) => {
                      if (el) cardEls.current.set(tool.toolId, el);
                      else cardEls.current.delete(tool.toolId);
                    }}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>

        <section className="sa-wiring" aria-labelledby="sa-wiring-title">
          <h2 id="sa-wiring-title" className="fd-h2">
            {COPY.sectionDeepGroundsTitle}
          </h2>
          <p className="fd-sub">{COPY.sectionDeepGroundsSub}</p>
          <ul className="sa-wire-list">
            {atlas.grounds.map((ground) => {
              const stone = foundationStone(ground.stoneId);
              return (
                <li key={ground.stoneId} className="sa-wire-row">
                  <button
                    type="button"
                    className="fd-chip"
                    onClick={() => onOpenFoundation(ground.stoneId)}
                  >
                    {stone ? foundationReadLabel(stone.toolId, stone.name) : ground.stoneId}
                  </button>
                  <span className="sa-wire-reason">{ground.reason}</span>
                </li>
              );
            })}
          </ul>

          <h2 className="fd-h2 sa-bridge-title">{COPY.sectionDeepBridgesTitle}</h2>
          <p className="fd-sub">{COPY.sectionDeepBridgesSub}</p>
          <ul className="sa-wire-list">
            {atlas.bridges.map((bridge) => {
              const target = sectionAtlasOf(bridge.sectionId);
              return (
                <li key={bridge.sectionId} className="sa-wire-row">
                  <button
                    type="button"
                    className="fd-chip"
                    onClick={() => onOpenSection(bridge.sectionId)}
                  >
                    {target ? sectionDeepTitle(target.name) : bridge.sectionId}
                  </button>
                  <span className="sa-wire-reason">{bridge.reason}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="fd-questions" aria-labelledby="sa-questions-title">
          <h2 id="sa-questions-title" className="fd-h2">
            {COPY.sectionDeepQuestionsTitle}
          </h2>
          <p className="fd-sub">{COPY.sectionDeepQuestionsSub}</p>
          <ol className="fd-q-list">
            {questionTools.map((tool) => (
              <li key={tool.toolId}>
                <button type="button" className="fd-q" onClick={() => openToolCard(tool.toolId)}>
                  <span className="fd-q-no tabular">{tool.toolId}</span>
                  <span className="fd-q-name">{tool.name}</span>
                  <span className="fd-q-text">{tool.ask}</span>
                  <IconChevron size={12} className="fd-q-chevron" />
                </button>
              </li>
            ))}
          </ol>
          <p className="fd-close">{atlas.close}</p>
        </section>
      </article>
      <BackTop />
    </div>
  );
}

function Skeleton({
  atlas,
  read,
  onPick,
}: {
  atlas: SectionAtlas;
  read: readonly string[];
  onPick: (toolId: string) => void;
}) {
  const byId = new Map(atlas.tools.map((tool) => [tool.toolId, tool]));
  return (
    <section className="fd-blueprint sa-skeleton" aria-label={COPY.sectionDeepSkeletonLabel}>
      <div className="fd-roof">
        <span className="fd-roof-line" aria-hidden="true" />
        <span className="fd-roof-label">{COPY.sectionDeepSkeletonLabel}</span>
        <span className="fd-roof-line" aria-hidden="true" />
      </div>
      <ol className="sa-layers">
        {atlas.groups.map((group, index) => (
          <li key={group.key} className="sa-layer">
            <div className="sa-layer-head">
              <span className="sa-layer-no tabular">{sectionDeepLayerNo(index)}</span>
              <span className="sa-layer-label">{group.label}</span>
              <span className="sa-layer-hint">{group.hint}</span>
            </div>
            <div className="sa-layer-tools">
              {group.toolIds.map((toolId) => {
                const tool = byId.get(toolId);
                if (!tool) return null;
                return (
                  <button key={toolId} type="button" className="sa-chip" onClick={() => onPick(toolId)}>
                    <span className="sa-chip-no tabular">{tool.toolId}</span>
                    <span className="sa-chip-name">{tool.name}</span>
                    {read.includes(toolId) ? (
                      <span className="sa-chip-check">
                        <IconCheck size={10} />
                        <span className="sr-only">{COPY.learnReadDone}</span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

interface CardProps {
  tool: AtlasTool;
  open: boolean;
  done: boolean;
  onToggle: () => void;
  onOpenTool: (id: string) => void;
  register: (el: HTMLElement | null) => void;
}

function ToolCard({ tool, open, done, onToggle, onOpenTool, register }: CardProps) {
  const bodyId = `sa-body-${tool.toolId}`;
  return (
    <article id={`sa-card-${tool.toolId}`} ref={register} className={`fd-stone sa-card${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="fd-stone-head"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={onToggle}
      >
        <span className="fd-stone-top">
          <span className="fd-stone-no tabular">{tool.toolId}</span>
          <span className="fd-stone-name">{tool.name}</span>
          <span className="fd-stone-role">{tool.role}</span>
          {done ? (
            <span className="fd-read-mark">
              <IconCheck size={11} />
              <span className="sr-only">{COPY.learnReadDone}</span>
            </span>
          ) : null}
          <IconChevron size={14} className={`fd-stone-chevron${open ? ' is-open' : ''}`} />
        </span>
        <span className="fd-stone-line">{tool.oneLine}</span>
      </button>

      {open ? (
        <div id={bodyId} className="fd-stone-body">
          <div className="fd-stone-main">
            <div className="fd-reading">
              {tool.reading.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
            <aside className="fd-aside">
              <dl className="fd-facts">
                <div className="fd-fact">
                  <dt>{COPY.foundationMisreadLabel}</dt>
                  <dd>{tool.misread}</dd>
                </div>
                <div className="fd-fact">
                  <dt>{COPY.foundationLeverLabel}</dt>
                  <dd>{tool.lever}</dd>
                </div>
              </dl>
            </aside>
          </div>

          <div className="fd-stone-foot">
            <p className="fd-ask">
              <span className="fd-ask-label">{COPY.foundationAskLabel}</span>
              <span className="fd-ask-text">{tool.ask}</span>
            </p>
            <div className="fd-stone-actions">
              <button type="button" className="btn btn-line btn-sm" onClick={() => onOpenTool(tool.toolId)}>
                {COPY.foundationReadOriginal} · {foundationReadLabel(tool.toolId, tool.name)} →
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </article>
  );
}