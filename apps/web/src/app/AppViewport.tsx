/**
 * 主视口与路由视图分派（M101-05 自 App.tsx 拆出）：受控展示组件，只按 `base` 路由选视图并透传已算好的数据与回调，
 * 不自持业务状态、不调 store / engine。
 */
import { Suspense } from 'react';
import { COPY, statsDailyQuestion } from '../design/copy.ts';
import { DocsRoute } from './DocsRoute.tsx';
import {
  CapsulesView,
  CognitiveMapView,
  ConflictView,
  LearnView,
  OnThisDayView,
  RandomView,
  ReviewView,
  StatsView,
  TopicView,
  WeeklyView,
} from './lazyViews.ts';
import { weeklyHash, type Route } from './router.ts';
import type { AppDerived } from './useAppDerived.ts';
import type { useHomePage } from '../hooks/useHomePage.ts';
import type { useNoteActions } from '../hooks/useNoteActions.ts';
import type { useTagPage } from '../hooks/useTagPage.ts';
import type { useTopics } from '../hooks/useTopics.ts';
import type { NoteCategory } from '../domain/notes/categoryFilter.ts';
import type { NoteView, TagNode } from '../domain/notes/view.ts';
import type { WebNoteStore } from '../store/web-store.ts';
import { Composer } from '../components/notes/Composer.tsx';
import { DeskNote } from '../components/home/DeskNote.tsx';
import { ComposerDock } from '../components/notes/ComposerDock.tsx';
import { RecallLens } from '../components/review/RecallLens.tsx';
import { HomeView } from '../views/HomeView.tsx';
import { TagView } from '../views/TagView.tsx';

type NoteActionsHook = ReturnType<typeof useNoteActions>;

export interface AppViewportProps {
  base: Route;
  route: Route;
  viewKey: string;
  kbChrome: boolean;
  now: number;
  /** 当前登录/本机用户键（回顾按人隔离节奏记录） */
  userKey: string;
  activeDate: string | null;
  activeCategory: NoteCategory | null;
  activeTagName: string | null;
  activeTagNode: TagNode | null;
  derived: AppDerived;
  /** 当前筛选后的笔记集合（全部笔记 / 日期 / 分类） */
  shownNotes: AppDerived['visible'];
  freshId: string | null;
  placeholderIndex: number;
  focusTick: number;
  sharePrefill: string | null;
  finePointer: boolean;
  store: WebNoteStore;
  version: number;
  refresh: () => void;
  createNote: NoteActionsHook['createNote'];
  actions: Pick<NoteActionsHook, 'onPin' | 'onEdit' | 'onDelete' | 'onTag'> & { canCopyLink: boolean };
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  navigate: (hash: string) => void;
  onSelectDate: (date: string | null) => void;
  onPrefillConsumed: () => void;
  /** 其它页面把一段话送进首页输入台（如每日回顾的今日一问「去输入台写」） */
  onPrefill: (text: string) => void;
  onAddTagMany: NoteActionsHook['onAddTagMany'];
  onResolveConflict: NoteActionsHook['onResolveConflict'];
  home: ReturnType<typeof useHomePage>;
  tagPage: ReturnType<typeof useTagPage>;
  topics: ReturnType<typeof useTopics>['topics'];
  searchLocal: (query: string) => Promise<Array<{ note: NoteView; score: number }>>;
}

export function AppViewport(props: AppViewportProps) {
  const {
    base,
    route,
    viewKey,
    kbChrome,
    now,
    userKey,
    activeDate,
    activeCategory,
    activeTagName,
    activeTagNode,
    derived,
    shownNotes,
    freshId,
    placeholderIndex,
    focusTick,
    sharePrefill,
    finePointer,
    store,
    version,
    refresh,
    createNote,
    actions,
    showToast,
    navigate,
    onSelectDate,
    onPrefillConsumed,
    onPrefill,
    onAddTagMany,
    onResolveConflict,
    home,
    tagPage,
    topics,
    searchLocal,
  } = props;
  const {
    visible,
    sealedActive,
    visibleActiveCount,
    tags,
    mentionNotes,
    dayNow,
    todayKey,
    isEmpty,
    trashedCount,
    onThisDay,
    onThisDayTotal,
  } = derived;
  const { pinned, timeline, groups } = home.list;
  // M143-01：主列版心与留白统一由 styles/layout-responsive.css 的 .app-main + tokens.css 版心令牌接管（按桌面宽度分档）
  const mainWidth = kbChrome
    ? 'docs-kb'
    : base.view === 'stats'
      ? 'stats'
      : base.view === 'map'
        ? 'map'
        : base.view === 'docs' || base.view === 'learn'
          ? 'tools'
          : 'reading';
  return (
    <main data-width={mainWidth} className="app-main mx-auto w-full flex-1">
      {/* 回看台时间镜头条（ADR-0065）：只挂在五个回看页上，与视图同宽；非回看页不渲染 */}
      <RecallLens view={base.view} />
      <Suspense
        fallback={
          <p className="empty-state" role="status">
            {COPY.pageLoading}
          </p>
        }
      >
        <div key={viewKey} className="view-in">
          {base.view === 'all' && (
            <HomeView
              activeDate={activeDate}
              activeCategory={activeCategory}
              todayKey={todayKey}
              shownCount={shownNotes.length}
              pinned={pinned}
              timeline={timeline}
              groups={groups}
              dayNow={dayNow}
              freshId={freshId}
              focusId={route.focusId}
              isEmpty={isEmpty}
              trashedCount={trashedCount}
              visibleActiveCount={visibleActiveCount}
              sealedCount={sealedActive.length}
              onThisDayTotal={onThisDayTotal}
              actions={actions}
              onNavigate={navigate}
              {...home.view}
              tags={tags}
              deskNote={
                <DeskNote
                  notes={visible}
                  now={now}
                  date={todayKey}
                  onCreate={createNote}
                  onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
                />
              }
              composer={
                (activeDate === null || activeDate === todayKey) && (
                  <ComposerDock>
                    <Composer
                      onSubmit={createNote}
                      onError={showToast}
                      placeholderIndex={placeholderIndex}
                      focusTick={focusTick}
                      tags={tags}
                      mentionNotes={mentionNotes}
                      prefill={sharePrefill}
                      onPrefillConsumed={onPrefillConsumed}
                      dailyQuestion={statsDailyQuestion(now)}
                      autoFocus={finePointer}
                    />
                  </ComposerDock>
                )
              }
            />
          )}

          {base.view === 'tag' && base.tagKey !== null && (
            <TagView
              key={base.tagKey}
              tagKey={base.tagKey}
              tagName={activeTagName ?? base.tagKey}
              node={activeTagNode}
              allNotes={visible}
              now={now}
              {...tagPage.view}
              onCreate={createNote}
              onError={showToast}
              tags={tags}
              mentionNotes={mentionNotes}
              placeholderIndex={placeholderIndex}
              focusTick={focusTick}
              onOpenTag={(key) => navigate(`#/tags/${encodeURIComponent(key)}`)}
              focusId={route.focusId}
              onAddTagMany={onAddTagMany}
              {...actions}
            />
          )}

          {base.view === 'topic' && base.topicId !== null && (
            <TopicView
              topicId={base.topicId}
              topics={topics}
              search={searchLocal}
              now={now}
              onTag={actions.onTag}
              onBack={() => navigate('#/')}
            />
          )}

          {base.view === 'review' && (
            <ReviewView
              notes={shownNotes}
              now={now}
              userKey={userKey}
              onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
              onWrite={() => navigate('#/')}
              onCreate={createNote}
              onPrefill={(text) => {
                onPrefill(text);
                navigate('#/');
              }}
              {...actions}
            />
          )}
          {base.view === 'weekly' && (
            <WeeklyView
              notes={visible}
              now={now}
              userKey={userKey}
              weekKey={base.weekKey}
              onWeek={(key) => navigate(weeklyHash(key))}
              onDate={(date) => onSelectDate(date)}
              onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
              onWrite={() => navigate('#/')}
              onCreate={createNote}
              {...actions}
            />
          )}
          {base.view === 'conflicts' && (
            <ConflictView
              notes={visible}
              onResolve={onResolveConflict}
              onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
              onBack={() => navigate('#/')}
            />
          )}
          {base.view === 'random' && (
            <RandomView notes={shownNotes} now={now} onBack={() => navigate('#/')} onCreate={createNote} {...actions} />
          )}
          {base.view === 'map' && (
            <CognitiveMapView
              notes={visible}
              now={now}
              onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
              onWalk={() => navigate('#/random')}
              onBack={() => navigate('#/')}
              onTag={actions.onTag}
            />
          )}
          {base.view === 'learn' && (
            <LearnView
              learnId={base.learnId}
              notes={visible}
              now={now}
              onCreate={createNote}
              onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
              onNavigate={navigate}
            />
          )}
          {base.view === 'docs' && (
            <DocsRoute
              store={store}
              version={version}
              route={base}
              showToast={showToast}
              onNavigate={navigate}
              refresh={refresh}
              createNote={createNote}
            />
          )}
          {base.view === 'stats' && (
            <StatsView
              notes={visible}
              now={now}
              onTag={actions.onTag}
              onDate={onSelectDate}
              onWrite={() => navigate('#/')}
            />
          )}
          {base.view === 'capsules' && (
            <CapsulesView notes={sealedActive} now={now} onDelete={actions.onDelete} onBack={() => navigate('#/')} />
          )}
          {base.view === 'onthisday' && (
            <OnThisDayView groups={onThisDay} now={now} onBack={() => navigate('#/')} {...actions} />
          )}
        </div>
      </Suspense>
    </main>
  );
}
