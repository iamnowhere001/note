/** 侧栏标签树之下的两个入口：主题（保存的搜索）列表与回收站入口（跟随标签树流动排列） */
import { COPY } from '../../design/copy.ts';
import type { TopicWithCount } from '../../domain/search/savedSearches.ts';
import type { NavKey } from '../../app/router.ts';
import { IconBook, IconTrash } from '../icons/Icon.tsx';
import { TopicMenu, type TopicMenuAction } from './TopicMenu.tsx';

interface Props {
  topics: TopicWithCount[];
  activeTopicId: string | null;
  nav: NavKey;
  onGo: (route: string) => void;
  onTopicAction: (id: string, action: TopicMenuAction) => void;
}

export function SidebarTopics({ topics, activeTopicId, nav, onGo, onTopicAction }: Props) {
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
              {/* 回收站跟随标签树流动排列（参考图：无分隔线、对齐顶层标签），不再固定在侧栏底部 */}
              <div className="mt-1 px-1.5">
                <ul className="tag-list" aria-label={COPY.navTrash}>
                  <li className="tag-node">
                    <div className={`tag-row${nav === 'trash' ? ' is-active' : ''}`}>
                      <button
                        type="button"
                        onClick={() => onGo('#/trash')}
                        data-view-prefetch="trash"
                        aria-current={nav === 'trash' ? 'page' : undefined}
                        className="tag-item"
                      >
                        <span className="tag-item-label">
                          <span className="tag-lead">
                            <IconTrash size={14} className="tag-trash-icon" />
                          </span>
                          <span className="tag-name">{COPY.navTrash}</span>
                        </span>
                      </button>
                    </div>
                  </li>
                </ul>
              </div>
    </>
  );
}
