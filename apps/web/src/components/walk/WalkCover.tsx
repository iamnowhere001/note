/** 随机漫步封面：步法选择（循迹 / 随缘）、可漫步事实与开始入口（M41-01） */
import type { ReactNode } from 'react';
import { COPY } from '../../design/copy.ts';
import { walkCoverFacts } from '../../design/walkCopy.ts';
import type { WalkMode } from '../../domain/walk/walk.ts';
import { IconArrowRight, IconCompass, IconRoute, IconShuffle } from '../icons/Icon.tsx';

interface Props {
  total: number;
  oldestDays: number;
  mode: WalkMode;
  onMode: (mode: WalkMode) => void;
  onStart: () => void;
  onBack: () => void;
}

export function WalkCover({ total, oldestDays, mode, onMode, onStart, onBack }: Props) {
  const modes: ReadonlyArray<{ id: WalkMode; label: string; desc: string; icon: ReactNode }> = [
    { id: 'trace', label: COPY.walkModeTrace, desc: COPY.walkModeTraceDesc, icon: <IconRoute size={18} /> },
    { id: 'drift', label: COPY.walkModeDrift, desc: COPY.walkModeDriftDesc, icon: <IconShuffle size={18} /> },
  ];
  return (
    <section className="panel walk-cover" aria-labelledby="walk-cover-title">
      <span className="walk-cover-mark" aria-hidden="true">
        <IconCompass size={26} />
      </span>
      <h2 id="walk-cover-title" className="walk-cover-title">
        {COPY.walkCoverTitle}
      </h2>
      <p className="walk-cover-sub">{COPY.walkCoverSub}</p>
      <p className="walk-cover-facts tabular">{walkCoverFacts(total, oldestDays)}</p>

      <div className="walk-modes" role="group" aria-label={COPY.walkModeLabel}>
        {modes.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`walk-mode${mode === item.id ? ' is-active' : ''}`}
            aria-pressed={mode === item.id}
            onClick={() => onMode(item.id)}
          >
            <span className="walk-mode-mark" aria-hidden="true">
              {item.icon}
            </span>
            <span className="walk-mode-body">
              <span className="walk-mode-name">{item.label}</span>
              <span className="walk-mode-desc">{item.desc}</span>
            </span>
            <span className="walk-mode-radio" aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className="walk-cover-actions">
        <button type="button" className="btn btn-primary walk-start" onClick={onStart}>
          {COPY.walkCoverStart}
          <IconArrowRight size={15} />
        </button>
        <button type="button" className="btn btn-text" onClick={onBack}>
          {COPY.randomBack}
        </button>
      </div>
      <p className="walk-cover-note">{COPY.walkCoverNote}</p>
    </section>
  );
}