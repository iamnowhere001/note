import { LEARN_FIGURE_COPY } from '../../design/learnFigureCopy.ts';
import type { LearnFigure as Figure } from '../../domain/learn/types.ts';

/** 讲义图示：steps（阶梯/流程）、layers（层级/冰山）、pair（对照）、triad（三支柱）四种版式 */
export function LearnFigure({ figure }: { figure: Figure }) {
  return (
    <figure className={`learn-figure learn-figure-${figure.kind}`}>
      <div className="learn-figure-head">
        <span className="learn-figure-kicker" aria-hidden="true">
          {LEARN_FIGURE_COPY.learnFigureKicker}
        </span>
        <span className="learn-figure-title">{figure.title}</span>
      </div>

      {figure.kind === 'steps' && (
        <ol className="learn-steps">
          {figure.items.map((item, index) => (
            <li key={item.label} className="learn-step">
              <span className="learn-step-no tabular" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="learn-step-body">
                <span className="learn-step-label">{item.label}</span>
                <span className="learn-step-text">{item.text}</span>
              </span>
            </li>
          ))}
        </ol>
      )}

      {figure.kind === 'layers' && (
        <div className="learn-layers">
          {figure.items.map((item) => (
            <div key={item.label} className={`learn-layer learn-layer-w${item.weight}`}>
              <div className="learn-layer-label">{item.label}</div>
              <div className="learn-layer-text">{item.text}</div>
            </div>
          ))}
        </div>
      )}

      {figure.kind === 'pair' && (
        <div className="learn-pair">
          <div className="learn-pair-col is-left">
            <div className="learn-pair-title">{figure.left.title}</div>
            <ul className="learn-pair-list">
              {figure.left.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="learn-pair-col is-right">
            <div className="learn-pair-title">{figure.right.title}</div>
            <ul className="learn-pair-list">
              {figure.right.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {figure.kind === 'triad' && (
        <div className="learn-triad-grid">
          {figure.items.map((item) => (
            <div key={item.label} className="learn-pillar">
              <div className="learn-pillar-label">{item.label}</div>
              <div className="learn-pillar-text">{item.text}</div>
            </div>
          ))}
        </div>
      )}

      {figure.caption && <figcaption className="learn-figure-caption">{figure.caption}</figcaption>}
    </figure>
  );
}
