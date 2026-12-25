/** 思维工具首页的板块索引卡与展开面板（M97-01）：卡片对齐知识库总览索引卡；
 *  网格模式点卡片在网格下方展开整行面板，列表模式在行下方原地展开。 */
import type { ReactNode } from 'react';
import { COPY, toolsGroupCount, toolsSectionRead } from '../../design/copy.ts';
import { sectionProgress } from '../../domain/tools/tools.ts';
import type { ToolSection } from '../../domain/tools/types.ts';
import { IconChevron } from '../icons/Icon.tsx';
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
  /** 列表模式展开时渲染在行下方；网格模式不传，交给 ToolsSectionPanel */
  children?: ReactNode;
}

export function ToolsSectionCard({ section, read, open, onToggle, children }: CardProps) {
  const progress = sectionProgress(section, read);
  const dirId = `tools-dir-${section.id}`;
  return (
    <article className={`tools-card tools-group${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="tools-card-face tools-group-head"
        aria-expanded={open}
        aria-controls={open && children ? dirId : undefined}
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
            <span className="tools-card-next-label">{COPY.toolsCardDone}</span>
          )}
        </span>
        <span className="tools-card-meta">
          <span className="tools-group-count tabular">{toolsGroupCount(progress.total)}</span>
          <span className="tools-card-progress tabular">{toolsSectionRead(progress.read, progress.total)}</span>
        </span>
      </button>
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
  children: ReactNode;
}

/** 网格模式展开的整行面板：板块头 + 双列讲次与子类目 */
export function ToolsSectionPanel({ section, read, onClose, children }: PanelProps) {
  const progress = sectionProgress(section, read);
  return (
    <section id={`tools-detail-${section.id}`} className="tools-panel" aria-label={section.name}>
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
