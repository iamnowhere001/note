/** 回看台时间镜头条（ADR-0065）：五个既有回看页顶部共用的一排纸签；不改路由，深链落在哪页就亮哪枚签 */
import { RECALL_NAV_COPY } from '../../design/recallCopy.ts';
import { RECALL_LENS_TABS, currentLensKey } from '../../domain/recall/lens.ts';

export function RecallLens({ view }: { view: string }) {
  const current = currentLensKey(view);
  if (!current) return null;
  return (
    <nav className="recall-lens" aria-label={RECALL_NAV_COPY.lensLabel}>
      <ul className="recall-lens-list">
        {RECALL_LENS_TABS.map((tab) => {
          const copy = RECALL_NAV_COPY.tabs[tab.key];
          const active = tab.key === current;
          return (
            <li key={tab.key} className="recall-lens-item">
              <a
                href={tab.route}
                data-view-prefetch={tab.key}
                aria-current={active ? 'page' : undefined}
                title={copy.full}
                className={`recall-lens-tab${active ? ' is-active' : ''}`}
              >
                {copy.short}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
