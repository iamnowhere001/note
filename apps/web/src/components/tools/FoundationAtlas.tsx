/** 基本世界观 · 地基页：地基剖面（六块基石）+ 每块基石的深度解读折叠卡 + 板块托举映射 + 地基自检六问。
 *  路由 `#/learn/diji`（全部收起）/ `#/learn/diji/<001–006>`（定位并展开某块基石）；文案全部来自 COPY。 */
import { useEffect, useRef, useState } from 'react';
import {
  COPY,
  foundationGroupLine,
  foundationReadLabel,
  foundationSectionLabel,
} from '../../design/copy.ts';
import { FOUNDATION_GROUPS, FOUNDATION_STONES, foundationSections } from '../../domain/tools/foundation.ts';
import { IconArrowLeft, IconCheck, IconChevron } from '../icons/Icon.tsx';
import { BackTop } from '../shell/BackTop.tsx';

interface Props {
  /** 从路由带入并展开的基石 id（'001'–'006'）；null 表示全部收起 */
  focus: string | null;
  /** 已读讲次（与首页 / 阅读页共用本机进度，M108-01 联动已读标记） */
  read: readonly string[];
  onOpenTool: (id: string) => void;
  onBack: () => void;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function FoundationAtlas({ focus, read, onOpenTool, onBack }: Props) {
  const [expanded, setExpanded] = useState<string | null>(focus);
  const stoneEls = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    if (!focus) return;
    setExpanded(focus);
    const frame = requestAnimationFrame(() => {
      stoneEls.current.get(focus)?.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus]);

  const scrollToStone = (toolId: string) => {
    const el = stoneEls.current.get(toolId);
    el?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  const openStone = (toolId: string) => {
    setExpanded(toolId);
    requestAnimationFrame(() => scrollToStone(toolId));
  };

  const toggleStone = (toolId: string) => {
    setExpanded((current) => (current === toolId ? null : toolId));
  };

  return (
    <div className="learn-page tools-page">
      <article className="tools-sheet fd-sheet" aria-labelledby="fd-title">
        <div className="learn-lesson-top">
          <button type="button" className="btn-text btn-sm learn-back" onClick={onBack}>
            <IconArrowLeft size={14} />
            {COPY.toolsBackHome}
          </button>
        </div>

        <header className="fd-cover">
          <p className="fd-kicker">{COPY.foundationKicker}</p>
          <h1 id="fd-title" className="fd-title">
            {COPY.foundationTitle}
          </h1>
          <p className="fd-lead">{COPY.foundationLead}</p>
          <blockquote className="fd-quote">
            <p>{COPY.foundationQuote}</p>
            <cite>{COPY.foundationQuoteNote}</cite>
          </blockquote>
        </header>

        <section className="fd-blueprint" aria-label={COPY.foundationStructureLabel}>
          <div className="fd-roof">
            <span className="fd-roof-line" aria-hidden="true" />
            <span className="fd-roof-label">{COPY.foundationRoofLabel}</span>
            <span className="fd-roof-line" aria-hidden="true" />
          </div>
          <ol className="fd-slabs">
            {FOUNDATION_STONES.map((stone) => {
              const active = expanded === stone.toolId;
              const done = read.includes(stone.toolId);
              return (
                <li key={stone.toolId} className={`fd-slab is-${stone.tier}`}>
                  <button
                    type="button"
                    className={`fd-slab-btn${active ? ' is-active' : ''}`}
                    aria-expanded={active}
                    onClick={() => openStone(stone.toolId)}
                  >
                    <span className="fd-slab-role">{stone.role}</span>
                    <span className="fd-slab-no tabular">{stone.toolId}</span>
                    <span className="fd-slab-nameline">
                      <span className="fd-slab-name">{stone.name}</span>
                      {done ? (
                        <span className="fd-read-mark">
                          <IconCheck size={11} />
                          <span className="sr-only">{COPY.learnReadDone}</span>
                        </span>
                      ) : null}
                    </span>
                    <span className="fd-slab-q">{stone.question}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="fd-ground">
            <span className="fd-ground-label">{COPY.foundationGroundLabel}</span>
            <ul className="fd-ground-groups">
              {FOUNDATION_GROUPS.map((group) => (
                <li key={group.key}>{foundationGroupLine(group.label, group.hint)}</li>
              ))}
            </ul>
          </div>
        </section>
        <p className="fd-blueprint-caption">{COPY.foundationStructureCaption}</p>

        <section className="fd-stones" aria-label={COPY.foundationReadingLabel}>
          {FOUNDATION_STONES.map((stone) => {
            const open = expanded === stone.toolId;
            const done = read.includes(stone.toolId);
            const bodyId = `fd-body-${stone.toolId}`;
            return (
              <article
                key={stone.toolId}
                id={`fd-stone-${stone.toolId}`}
                ref={(el) => {
                  if (el) stoneEls.current.set(stone.toolId, el);
                  else stoneEls.current.delete(stone.toolId);
                }}
                className={`fd-stone${open ? ' is-open' : ''}`}
              >
                <button
                  type="button"
                  className="fd-stone-head"
                  aria-expanded={open}
                  aria-controls={bodyId}
                  onClick={() => toggleStone(stone.toolId)}
                >
                  <span className="fd-stone-top">
                    <span className="fd-stone-no tabular">{stone.toolId}</span>
                    <span className="fd-stone-name">{stone.name}</span>
                    <span className="fd-stone-role">{stone.role}</span>
                    {done ? (
                      <span className="fd-read-mark">
                        <IconCheck size={11} />
                        <span className="sr-only">{COPY.learnReadDone}</span>
                      </span>
                    ) : null}
                    <IconChevron size={14} className={`fd-stone-chevron${open ? ' is-open' : ''}`} />
                  </span>
                  <span className="fd-stone-line">{stone.oneLine}</span>
                </button>

                {open ? (
                  <div id={bodyId} className="fd-stone-body">
                    <div className="fd-stone-main">
                      <div className="fd-reading">
                        {stone.reading.map((paragraph, index) => (
                          <p key={index}>{paragraph}</p>
                        ))}
                      </div>
                      <aside className="fd-aside">
                        <dl className="fd-facts">
                          <div className="fd-fact">
                            <dt>{COPY.foundationOverturnsLabel}</dt>
                            <dd>{stone.overturns}</dd>
                          </div>
                          <div className="fd-fact">
                            <dt>{COPY.foundationMisreadLabel}</dt>
                            <dd>{stone.misread}</dd>
                          </div>
                          <div className="fd-fact">
                            <dt>{COPY.foundationLeverLabel}</dt>
                            <dd>{stone.lever}</dd>
                          </div>
                        </dl>
                      </aside>
                    </div>

                    <div className="fd-stone-foot">
                      <p className="fd-ask">
                        <span className="fd-ask-label">{COPY.foundationAskLabel}</span>
                        <span className="fd-ask-text">{stone.ask}</span>
                      </p>
                      <div className="fd-supports">
                        <h3 className="fd-mini-title">{COPY.foundationSupportsLabel}</h3>
                        <ul className="fd-support-list">
                          {stone.supports.map((support) => (
                            <li key={support.ordinal} className="fd-support">
                              <span className="fd-support-sec tabular">
                                {foundationSectionLabel(support.ordinal, support.name)}
                              </span>
                              <span className="fd-support-reason">{support.reason}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="fd-stone-actions">
                        <button type="button" className="btn btn-line btn-sm" onClick={() => onOpenTool(stone.toolId)}>
                          {COPY.foundationReadOriginal} · {foundationReadLabel(stone.toolId, stone.name)} →
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </section>

        <section className="fd-map" aria-labelledby="fd-map-title">
          <h2 id="fd-map-title" className="fd-h2">
            {COPY.foundationMapTitle}
          </h2>
          <p className="fd-sub">{COPY.foundationMapSub}</p>
          <ul className="fd-map-list">
            {foundationSections().map((section) => (
              <li key={section.ordinal} className="fd-map-row">
                <div className="fd-map-sec">
                  <span className="fd-map-ord tabular">{section.ordinal}</span>
                  <span className="fd-map-name">{section.name}</span>
                </div>
                <ul className="fd-map-uses">
                  {section.stones.map(({ stone, reason }) => (
                    <li key={stone.toolId} className="fd-use">
                      <button type="button" className="fd-chip" onClick={() => openStone(stone.toolId)}>
                        {stone.name}
                      </button>
                      <span className="fd-use-reason">{reason}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>

        <section className="fd-questions" aria-labelledby="fd-questions-title">
          <h2 id="fd-questions-title" className="fd-h2">
            {COPY.foundationQuestionsTitle}
          </h2>
          <p className="fd-sub">{COPY.foundationQuestionsSub}</p>
          <ol className="fd-q-list">
            {FOUNDATION_STONES.map((stone) => (
              <li key={stone.toolId}>
                <button type="button" className="fd-q" onClick={() => openStone(stone.toolId)}>
                  <span className="fd-q-no tabular">{stone.toolId}</span>
                  <span className="fd-q-name">{stone.name}</span>
                  <span className="fd-q-text">{stone.ask}</span>
                  <IconChevron size={12} className="fd-q-chevron" />
                </button>
              </li>
            ))}
          </ol>
          <p className="fd-close">{COPY.foundationClose}</p>
        </section>
      </article>
      <BackTop />
    </div>
  );
}