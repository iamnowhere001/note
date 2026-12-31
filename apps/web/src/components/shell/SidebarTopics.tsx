/** 侧栏标签树之下的主题（保存的搜索）列表（跟随标签树流动排列） */
import { COPY } from '../../design/copy.ts';
import type { TopicWithCount } from '../../domain/search/savedSearches.ts';
import { IconBook } from '../icons/Icon.tsx';
import { TopicMenu, type TopicMenuAction } from './TopicMenu.tsx';

interface Props {
  topics: TopicWithCount[];
  activeTopicId: string | null;
  onGo: (route: string) => void;
  onTopicAction: (id: string, action: TopicMenuAction) => void;
}

export function SidebarTopics({ topics, activeTopicId, onGo, onTopicAction }: Props) {
  return (
    <>
      {topics.length > 0 && (
        <div className="mt-6 px-1.5">
          <div className="side-label !px-0">{COPY.topicsTitle}</div>
          <ul className="tag-list mt-2">
            {topics.map((t) => {
              const active = activeTopicId === t.id;
              return (
                <li key={t.id} className="tag-node">
                  <div className={`tag-row${active ? ' is-active' : ''}`}>
                    <button
                      type="button"
                      onClick={() => onGo(`#/topic/${encodeURIComponent(t.id)}`)}
                      title={t.query}
                      aria-current={active ? 'page' : undefined}
                      className="tag-item"
                    >
                      <span className="tag-item-label">
                        <span className="tag-lead">
                          <span className="topic-glyph" aria-hidden="true">
                            <IconBook size={13} />
                          </span>
                        </span>
                        <span className="tag-name">{t.name}</span>
                      </span>
                      <span className="tag-row-meta">
                        <span className="tag-count tabular">{t.count}</span>
                      </span>
                    </button>
                    <TopicMenu topic={t} onAction={onTopicAction} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}
