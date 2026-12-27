/** 卷首 / 尾声拆解页的原生模块：发刊词三条路径、系统四件套、九条路线、四层境界；尾声三类悬崖、两个定义、三重检验、副产品与收束。 */
import { ATLAS_COPY as COPY, bookendSectionChip } from '../../design/learnAtlasCopy.ts';
import { sectionLabelOf } from '../../domain/tools/atlasGraph.ts';
import {
  BOOKEND_SECTION_LINKS,
  bookendChapter,
  chapterSectionReasons,
} from '../../domain/tools/atlas/bookends.ts';
import {
  EPILOGUE_BYPRODUCTS,
  EPILOGUE_CLIFFS,
  EPILOGUE_CLOSING,
  EPILOGUE_LOOP,
  EPILOGUE_MEANING,
  EPILOGUE_TESTS,
  PREFACE_LEVELS,
  PREFACE_PATHS,
  PREFACE_SYSTEM_PIECES,
} from '../../domain/tools/atlas/bookendModules.ts';
import { findToolRef } from '../../domain/tools/tools.ts';
import type { ToolsCatalog } from '../../domain/tools/types.ts';

export function PrefaceModule({
  chapterKey,
  catalog,
  onOpenSection,
  onOpenTool,
}: {
  chapterKey: string;
  catalog: ToolsCatalog;
  onOpenSection: (sectionId: string) => void;
  onOpenTool: (id: string) => void;
}) {
  if (chapterKey === 'why') {
    return (
      <section className="bk-module" aria-labelledby="bk-paths-title">
        <h3 id="bk-paths-title" className="bk-sub-title">{COPY.bookendPathsTitle}</h3>
        <p className="bk-sub-desc">{COPY.bookendPathsSub}</p>
        <div className="bk-paths">
          {PREFACE_PATHS.map((path, index) => (
            <article key={path.label} className={`bk-path${index === 2 ? ' is-key' : ''}`}>
              <p className="bk-path-label">{path.label}</p>
              <dl className="bk-path-facts">
                <div><dt>{COPY.bookendPathModel}</dt><dd>{path.model}</dd></div>
                <div><dt>{COPY.bookendPathBet}</dt><dd>{path.bet}</dd></div>
                <div><dt>{COPY.bookendPathOutcome}</dt><dd>{path.outcome}</dd></div>
              </dl>
            </article>
          ))}
        </div>
      </section>
    );
  }
  if (chapterKey === 'system') {
    return (
      <section className="bk-module" aria-labelledby="bk-system-title">
        <h3 id="bk-system-title" className="bk-sub-title">{COPY.bookendFourTitle}</h3>
        <p className="bk-sub-desc">{COPY.bookendFourSub}</p>
        <div className="bk-pieces">
          {PREFACE_SYSTEM_PIECES.map((piece) => (
            <article key={piece.key} className="bk-piece">
              <p className="bk-piece-role">{piece.role}</p>
              <h4 className="bk-piece-name">{piece.name}</h4>
              <p className="bk-piece-desc">{piece.desc}</p>
              <div className="bk-piece-links">
                {piece.sections.map((sectionId) => (
                  <button
                    key={sectionId}
                    type="button"
                    className="bk-chip"
                    onClick={() => onOpenSection(sectionId)}
                  >
                    {buttonSectionLabel(sectionId)}
                  </button>
                ))}
              </div>
              <div className="bk-piece-tools">
                {piece.toolIds.map((toolId) => {
                  const ref = findToolRef(catalog, toolId);
                  return ref ? (
                    <button key={toolId} type="button" className="bk-tool-inline" onClick={() => onOpenTool(toolId)}>
                      {toolId} {ref.lead}
                    </button>
                  ) : null;
                })}
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }
  if (chapterKey === 'nine') {
    return <NineRoutes />;
  }
  return (
    <section className="bk-module" aria-labelledby="bk-levels-title">
      <h3 id="bk-levels-title" className="bk-sub-title">{COPY.bookendLevelsTitle}</h3>
      <p className="bk-sub-desc">{COPY.bookendLevelsSub}</p>
      <ol className="bk-levels">
        {PREFACE_LEVELS.map((level, index) => (
          <li key={level.key} className="bk-level">
            <span className="bk-level-no tabular">{index + 1}</span>
            <div>
              <h4 className="bk-level-name">{level.label}</h4>
              <p className="bk-level-desc">{level.desc}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function NineRoutes() {
  return (
    <section className="bk-module" aria-labelledby="bk-nine-title">
      <h3 id="bk-nine-title" className="bk-sub-title">{COPY.bookendNineTitle}</h3>
      <p className="bk-sub-desc">{COPY.bookendNineSub}</p>
      <NineRouteList />
    </section>
  );
}

function NineRouteList() {
  const chapterReasons = new Map(
    chapterSectionReasons('preface', bookendChapter('preface', 'nine')).map((item) => [item.sectionId, item.reason]),
  );
  return (
    <ol className="bk-routes">
      {BOOKEND_SECTION_LINKS.map((link) => (
        <li key={link.sectionId} className="bk-route">
          <span className="bk-route-name">{sectionLabelOf(link.sectionId)}</span>
          <p className="bk-route-reason">{chapterReasons.get(link.sectionId) ?? link.preface.reason}</p>
        </li>
      ))}
    </ol>
  );
}

export function EpilogueModule({
  chapterKey,
  catalog,
  onOpenTool,
}: {
  chapterKey: string;
  catalog: ToolsCatalog;
  onOpenTool: (id: string) => void;
}) {
  if (chapterKey === 'no-reward') {
    return (
      <section className="bk-module" aria-labelledby="bk-cliffs-title">
        <h3 id="bk-cliffs-title" className="bk-sub-title">{COPY.bookendCliffsTitle}</h3>
        <div className="bk-cliffs">
          {EPILOGUE_CLIFFS.map((item) => (
            <article key={item.key} className="bk-cliff">
              <h4 className="bk-piece-name">{item.label}</h4>
              <p className="bk-piece-desc">{item.desc}</p>
            </article>
          ))}
        </div>
      </section>
    );
  }
  if (chapterKey === 'explore-generate') {
    return (
      <section className="bk-module" aria-labelledby="bk-meaning-title">
        <h3 id="bk-meaning-title" className="bk-sub-title">{COPY.bookendMeaningTitle}</h3>
        <div className="bk-meanings">
          {EPILOGUE_MEANING.map((item) => (
            <article key={item.key} className="bk-meaning">
              <h4 className="bk-meaning-name">
                {item.key === 'explore' ? COPY.bookendDefinitionExplore : COPY.bookendDefinitionGenerate}
              </h4>
              <p className="bk-piece-desc">{item.desc}</p>
            </article>
          ))}
        </div>
      </section>
    );
  }
  if (chapterKey === 'three-tests') {
    return (
      <section className="bk-module" aria-labelledby="bk-tests-title">
        <h3 id="bk-tests-title" className="bk-sub-title">{COPY.bookendTestsTitle}</h3>
        <ol className="bk-tests">
          {EPILOGUE_TESTS.map((test, index) => (
            <li key={test.key} className="bk-test">
              <span className="bk-test-no tabular">{index + 1}</span>
              <div>
                <h4 className="bk-test-name">{test.label}</h4>
                <p className="bk-test-desc">{test.desc}</p>
              </div>
            </li>
          ))}
        </ol>
        <h4 className="bk-loop-title">{COPY.bookendLoopTitle}</h4>
        <ol className="bk-loop">
          {EPILOGUE_LOOP.map((step, index) => (
            <li key={step} className="bk-loop-step">
              <span>{step}</span>
              {index < EPILOGUE_LOOP.length - 1 ? <span className="bk-loop-arrow" aria-hidden="true">→</span> : null}
            </li>
          ))}
        </ol>
      </section>
    );
  }
  if (chapterKey === 'byproducts') {
    return (
      <section className="bk-module" aria-labelledby="bk-byproducts-title">
        <h3 id="bk-byproducts-title" className="bk-sub-title">{COPY.bookendByproductsTitle}</h3>
        <p className="bk-sub-desc">{COPY.bookendByproductsSub}</p>
        <ul className="bk-byproducts">
          {EPILOGUE_BYPRODUCTS.map((item) => (
            <li key={item.label} className="bk-byproduct">
              <h4 className="bk-byproduct-name">{item.label}</h4>
              <p className="bk-byproduct-desc">{item.desc}</p>
              <div className="bk-piece-tools">
                {item.toolIds.map((toolId) => {
                  const ref = findToolRef(catalog, toolId);
                  return ref ? (
                    <button key={toolId} type="button" className="bk-tool-inline" onClick={() => onOpenTool(toolId)}>
                      {toolId} {ref.lead}
                    </button>
                  ) : null;
                })}
              </div>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section className="bk-module bk-closing" aria-label={COPY.bookendClosingLabel}>
      <span className="bk-closing-label">{COPY.bookendClosingLabel}</span>
      <p className="bk-closing-text">{EPILOGUE_CLOSING}</p>
    </section>
  );
}

function buttonSectionLabel(sectionId: string): string {
  const label = sectionLabelOf(sectionId);
  const [ordinal, ...rest] = label.split(' ');
  return bookendSectionChip(ordinal ?? '', rest.join(' '));
}