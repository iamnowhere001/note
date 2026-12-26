/** 非首页视图的按需加载入口：首屏只保留时间线 / 输入台 / 搜索，其余路由视图与设置弹窗按需加载（可预取，M95-01） */
import { createLazyView } from './lazyView.ts';

const stats = createLazyView(() => import('../views/StatsView.tsx').then((m) => ({ default: m.StatsView })), 'StatsView');
const review = createLazyView(() => import('../views/ReviewView.tsx').then((m) => ({ default: m.ReviewView })), 'ReviewView');
const weekly = createLazyView(() => import('../views/WeeklyView.tsx').then((m) => ({ default: m.WeeklyView })), 'WeeklyView');
const random = createLazyView(() => import('../views/RandomView.tsx').then((m) => ({ default: m.RandomView })), 'RandomView');
const cognitiveMap = createLazyView(() => import('../views/CognitiveMapView.tsx').then((m) => ({ default: m.CognitiveMapView })), 'CognitiveMapView');
const learn = createLazyView(() => import('../views/LearnView.tsx').then((m) => ({ default: m.LearnView })), 'LearnView');
const trash = createLazyView(() => import('../views/TrashView.tsx').then((m) => ({ default: m.TrashView })), 'TrashView');
const topic = createLazyView(() => import('../views/TopicView.tsx').then((m) => ({ default: m.TopicView })), 'TopicView');
const capsules = createLazyView(() => import('../views/CapsulesView.tsx').then((m) => ({ default: m.CapsulesView })), 'CapsulesView');
const onThisDay = createLazyView(() => import('../views/OnThisDayView.tsx').then((m) => ({ default: m.OnThisDayView })), 'OnThisDayView');
const conflict = createLazyView(() => import('../views/ConflictView.tsx').then((m) => ({ default: m.ConflictView })), 'ConflictView');
const tagDialog = createLazyView(() => import('../components/tags/TagDialog.tsx').then((m) => ({ default: m.TagDialog })), 'TagDialog');
const historyDialog = createLazyView(() => import('../views/HistoryDialog.tsx').then((m) => ({ default: m.HistoryDialog })), 'HistoryDialog');
const relatedDialog = createLazyView(() => import('../views/RelatedDialog.tsx').then((m) => ({ default: m.RelatedDialog })), 'RelatedDialog');
const docs = createLazyView(() => import('../views/DocsView.tsx').then((m) => ({ default: m.DocsView })), 'DocsView');
const settings = createLazyView(() => import('../views/SettingsView.tsx').then((m) => ({ default: m.SettingsView })), 'SettingsView');
const updateIndicator = createLazyView(() => import('../components/shell/UpdateIndicator.tsx').then((m) => ({ default: m.UpdateIndicator })), 'UpdateIndicator');

export const StatsView = stats.View;
export const ReviewView = review.View;
export const WeeklyView = weekly.View;
export const RandomView = random.View;
export const CognitiveMapView = cognitiveMap.View;
export const LearnView = learn.View;
export const TrashView = trash.View;
export const TopicView = topic.View;
export const CapsulesView = capsules.View;
export const OnThisDayView = onThisDay.View;
export const ConflictView = conflict.View;
export const TagDialog = tagDialog.View;
export const HistoryDialog = historyDialog.View;
export const RelatedDialog = relatedDialog.View;
export const DocsView = docs.View;
export const SettingsView = settings.View;
export const UpdateIndicator = updateIndicator.View;

/** 可预取的路由视图（主题页需要具体 id，不参与预取） */
export type PrefetchableView =
  | 'review'
  | 'weekly'
  | 'random'
  | 'map'
  | 'learn'
  | 'stats'
  | 'docs'
  | 'trash'
  | 'settings'
  | 'conflicts'
  | 'capsules'
  | 'onthisday';

const PRELOADERS: Record<PrefetchableView, () => Promise<void>> = {
  review: review.preload,
  weekly: weekly.preload,
  random: random.preload,
  map: cognitiveMap.preload,
  learn: learn.preload,
  stats: stats.preload,
  docs: docs.preload,
  trash: trash.preload,
  settings: settings.preload,
  conflicts: conflict.preload,
  capsules: capsules.preload,
  onthisday: onThisDay.preload,
};

const LOADERS: Record<PrefetchableView, () => boolean> = {
  review: review.isLoaded,
  weekly: weekly.isLoaded,
  random: random.isLoaded,
  map: cognitiveMap.isLoaded,
  learn: learn.isLoaded,
  stats: stats.isLoaded,
  docs: docs.isLoaded,
  trash: trash.isLoaded,
  settings: settings.isLoaded,
  conflicts: conflict.isLoaded,
  capsules: capsules.isLoaded,
  onthisday: onThisDay.isLoaded,
};

/** 预取某个路由视图的分块（幂等；失败静默，点击导航时会再试一次） */
export function preloadView(id: PrefetchableView): Promise<void> {
  return PRELOADERS[id]().catch(() => undefined);
}

/** 该视图分块是否已就绪（就绪后渲染同步完成，不再挂起 Suspense） */
export function isViewLoaded(id: PrefetchableView): boolean {
  return LOADERS[id]();
}