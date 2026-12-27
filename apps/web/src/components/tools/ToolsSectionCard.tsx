/** 思维工具首页的板块索引卡与展开面板（M97-01 / M108-01）：卡片对齐知识库总览索引卡；
 *  网格模式点卡片在所在行下方原地展开整行面板（M108-01），列表 / 窄屏在卡片内原地展开。 */
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { toolsGroupCount, toolsSectionRead } from '../../design/copy.ts';
import { ATLAS_COPY as COPY } from '../../design/learnAtlasCopy.ts';
import { sectionProgress } from '../../domain/tools/tools.ts';
import type { ToolSection } from '../../domain/tools/types.ts';
import { IconCheck, IconChevron } from '../icons/Icon.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';

const SECTION_ICONS: Record<string, string> = {
  worldview: '🧭',
  growth: '🌱',
  decision: '🎯',
  learning: '🎓',
  money: '💰',
  society: '💬',
  leader: '⭐',
  evolution: '🧪',
  meta: '🔭',
};

interface CardProps {
  section: ToolSection;
  read: readonly string[];
  open: boolean;
  onToggle: () => void;
  /** 板块脉络直达地址与处理器（卡片直接露出「看脉络 →」） */
  atlasHref: string;
  onOpenAtlas: () => void;
  /** 网格模式展开时面板（ToolsSectionPanel）的 id，用于 aria-controls */
  panelId?: string;
  buttonRef?: (el: HTMLButtonElement | null) => void;
  /** 列表模式 / 窄屏展开时渲染在卡片内；网格模式不传，交给所在行后的 ToolsSectionPanel */
  children?: ReactNode;
}

export function ToolsSectionCard({ section, read, open, onToggle, atlasHref, onOpenAtlas, panelId, buttonRef, children }: CardProps) {
  const progress = sectionProgress(section, read);
  const dirId = `tools-dir-${section.id}`;
  const pct = progress.total > 0 ? Math.round((progress.read / progress.total) * 100) : 0;
  const controls = open ? (panelId ?? (children ? dirId : undefined)) : undefined;
  const meterStyle = { '--tools-meter': `${pct}%` } as CSSProperties;
  return (
    <article className={`tools-card tools-group${open ? ' is-open' : ''}${progress.next ? '' : ' is-done'}`}>
      <button
        ref={buttonRef}
        type="button"
        className="tools-card-face tools-group-head"
        aria-expanded={open}
        aria-controls={controls}
        onClick={onToggle}
      >
        <span className="tools-card-top">
          <span className="tools-card-icon" aria-hidden="true">
            <PresetIcon icon={SECTION_ICONS[section.id] ?? '📘'} size={34} />
          </span>
          <span className="tools-card-name">{section.name}</span>
          <IconChevron size={14} className={`tools-group-chevron${open ? ' is-open' : ''}`} />
        </span>
        <span className="tools-card-desc">{section.blurb}</span>
        <span className="tools-card-next">
          {progress.next ? (
            <>
              <span className="tools-card-next-label">{COPY.toolsCardNext}</span>
              <span className="tools-card-next-title">{progress.next.lead}</span>
            </>
          ) : (
            <span className="tools-card-next-label tools-card-done">
              <IconCheck size={12} />
              {COPY.toolsCardDone}
            </span>
          )}
        </span>
        <span className="tools-card-meta">
          <span className="tools-group-count tabular">{toolsGroupCount(progress.total)}</span>
          <span className="tools-card-progress tabular">{toolsSectionRead(progress.read, progress.total)}</span>
        </span>
        <span className="tools-card-meter" style={meterStyle} aria-hidden="true" />
      </button>
      <a
        className="tools-card-atlas"
        href={atlasHref}
        onClick={(e) => {
          e.preventDefault();
          onOpenAtlas();
        }}
      >
        {COPY.toolsCardAtlas} →
      </a>
      {open && children ? (
        <div id={dirId} className="tools-card-dir">
          <ul className="tools-rows">{children}</ul>
        </div>
      ) : null}
    </article>
  );
}

interface PanelProps {
  section: ToolSection;
  read: readonly string[];
  onClose: () => void;
  atlasHref: string;
  onOpenAtlas: () => void;
  children: ReactNode;
}

/** 网格模式展开的整行面板：板块头 + 双列讲次与子类目 */
export function ToolsSectionPanel({ section, read, onClose, atlasHref, onOpenAtlas, children }: PanelProps) {
  const progress = sectionProgress(section, read);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
  };
  return (
    <section id={`tools-detail-${section.id}`} className="tools-panel" aria-label={section.name} onKeyDown={onKeyDown}>
      <header className="tools-panel-head">
        <span className="tools-panel-icon" aria-hidden="true">
          <PresetIcon icon={SECTION_ICONS[section.id] ?? '📘'} size={30} />
        </span>
        <div className="tools-panel-heading">
          <h3 className="tools-panel-title">
            <span className="tools-panel-ord tabular">{section.ordinal}</span>
            {section.name}
          </h3>
          <p className="tools-panel-desc">{section.blurb}</p>
        </div>
        <span className="tools-panel-meta tabular">
          <span>{toolsGroupCount(progress.total)}</span>
          <span>{toolsSectionRead(progress.read, progress.total)}</span>
        </span>
        <a
          className="btn btn-text btn-sm tools-panel-atlas"
          href={atlasHref}
          onClick={(e) => {
            e.preventDefault();
            onOpenAtlas();
          }}
        >
          {COPY.sectionDeepOpen} →
        </a>
        <button type="button" className="btn btn-text btn-sm tools-panel-close" onClick={onClose}>
          {COPY.toolsCollapse}
        </button>
      </header>
      <div className="tools-panel-body">
        <ul className="tools-rows">{children}</ul>
      </div>
    </section>
  );
}
