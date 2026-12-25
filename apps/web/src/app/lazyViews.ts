/** 非首页视图的按需加载入口：首屏只保留时间线 / 输入台 / 搜索，其余路由视图与设置弹窗按需加载 */
import { lazy } from 'react';

export const StatsView = lazy(() => import('../views/StatsView.tsx').then((m) => ({ default: m.StatsView })));
export const ReviewView = lazy(() => import('../views/ReviewView.tsx').then((m) => ({ default: m.ReviewView })));
export const WeeklyView = lazy(() => import('../views/WeeklyView.tsx').then((m) => ({ default: m.WeeklyView })));
export const RandomView = lazy(() => import('../views/RandomView.tsx').then((m) => ({ default: m.RandomView })));
export const CognitiveMapView = lazy(() => import('../views/CognitiveMapView.tsx').then((m) => ({ default: m.CognitiveMapView })));
export const LearnView = lazy(() => import('../views/LearnView.tsx').then((m) => ({ default: m.LearnView })));
export const TrashView = lazy(() => import('../views/TrashView.tsx').then((m) => ({ default: m.TrashView })));
export const TopicView = lazy(() => import('../views/TopicView.tsx').then((m) => ({ default: m.TopicView })));
export const CapsulesView = lazy(() => import('../views/CapsulesView.tsx').then((m) => ({ default: m.CapsulesView })));
export const OnThisDayView = lazy(() => import('../views/OnThisDayView.tsx').then((m) => ({ default: m.OnThisDayView })));
export const ConflictView = lazy(() => import('../views/ConflictView.tsx').then((m) => ({ default: m.ConflictView })));
export const TagDialog = lazy(() => import('../components/tags/TagDialog.tsx').then((m) => ({ default: m.TagDialog })));
export const HistoryDialog = lazy(() => import('../views/HistoryDialog.tsx').then((m) => ({ default: m.HistoryDialog })));
export const RelatedDialog = lazy(() => import('../views/RelatedDialog.tsx').then((m) => ({ default: m.RelatedDialog })));
export const DocsView = lazy(() => import('../views/DocsView.tsx').then((m) => ({ default: m.DocsView })));
export const SettingsView = lazy(() => import('../views/SettingsView.tsx').then((m) => ({ default: m.SettingsView })));

export const UpdateIndicator = lazy(() => import('../components/shell/UpdateIndicator.tsx').then((m) => ({ default: m.UpdateIndicator })));
