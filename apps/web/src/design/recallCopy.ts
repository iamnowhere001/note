/** 回看台（ADR-0065）用户可见文案：侧栏单入口「回看台」与页顶时间镜头条的五枚纸签（短签 + 完整页名） */
import { COPY } from './copy.ts';

export const RECALL_NAV_COPY = {
  /** 侧栏「回看」组的唯一条目（→ #/review，默认今日） */
  navHub: '回看台',
  /** 镜头条 nav 的 aria-label */
  lensLabel: '回看时间尺度',
  tabs: {
    review: { short: '今日', full: COPY.navReview },
    weekly: { short: '本周', full: COPY.navWeekly },
    random: { short: '漫步', full: COPY.navRandom },
    map: { short: '地图', full: COPY.navCognitiveMap },
    stats: { short: '统计', full: COPY.navStats },
  },
} as const;
