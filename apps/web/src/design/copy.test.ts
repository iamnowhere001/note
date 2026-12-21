/** 体验守卫 E4 / E9：文案键快照 + 不打扰（禁止成功类 Toast 文案） */
import { describe, expect, it } from 'vitest';
import {
  COPY,
  PLACEHOLDERS,
  categoryLabel,
  imageCounterLabel,
  dateFilterSummary,
  dateWeekday,
  dayFolioCount,
  heatCellAria,
  heatCellTip,
  heatCellTitle,
  placeholderAt,
  updateBytesLabel,
  updateDownloadingBadge,
  updateDownloadingTitle,
  updateErrorDesc,
  updateEtaLabel,
  updateNotesMore,
  updateProgressAria,
  updateProgressSummary,
  updateSizeLabel,
  updateSpeedLabel,
} from './copy.ts';
import {
  statsAvgHint,
  statsBarTip,
  statsDateLabel,
  statsDayAria,
  statsDayTip,
  statsHeatSummary,
  statsHourPeak,
  statsHourTip,
  statsLengthMeta,
  statsMaxDayHint,
  statsMonthDaysLabel,
  statsMonthLabel,
  statsStreakHint,
  statsWeekdayPeak,
  statsWeekdayTip,
  statsYearTotal,
  weeklyAllHint,
  weeklyAllTab,
  weeklyCharsHint,
  weeklyDayAction,
  weeklyDayFutureLabel,
  weeklyDayLabel,
  weeklyNotesHint,
  weeklyPeakDayHint,
  weeklyPickerLabel,
  weeklyPickerMeta,
  weeklyPicksHint,
  weeklyRelativeLabel,
  weeklySubtitle,
  weeklyTagsMeta,
  weeklyTopTagHint,
} from './copyTemplates.ts';

const REQUIRED_KEYS = [
  'appName',
  'emptyFirst',
  'searchEmpty',
  'reviewEmpty',
  'randomEmpty',
  'offline',
  'localOnly',
  'syncSyncing',
  'syncOldClient',
  'conflictHint',
  'movedToTrash',
  'undo',
  'send',
  'navAll',
  'navReview',
  'navRandom',
  'navStats',
  'navTrash',
  'navSettings',
  'settingsTitle',
  'composerHint',
  'composerFormat',
  'composerBold',
  'composerUnderline',
  'composerStrike',
  'composerBulletList',
  'composerOrderedList',
  'composerDivider',
  'composerMention',
  'composerCreateTag',
  'composerCreateTagMeta',
  'composerTagCompletion',
  'mentionPickerLabel',
  'mentionOpen',
  'mentionUntitled',
  'loginFailed',
  'trashEmpty',
  'tagMore',
  'tagPin',
  'tagUnpin',
  'tagEdit',
  'tagMove',
  'tagDelete',
  'tagEditTitle',
  'tagMoveTitle',
  'tagDeleteTitle',
  'tagSearch',
  'tagSearchPlaceholder',
  'tagSearchClear',
  'tagSearchEmpty',
  'tagSort',
  'tagSortTitle',
  'tagSortHint',
  'tagSortDrag',
  'tagSortUp',
  'tagSortDown',
  'tagSortReset',
  'tagSortSave',
  'settingsSecGeneral',
  'settingsSecSmart',
  'settingsSecShortcuts',
  'settingsSecSync',
  'settingsSecReview',
  'settingsSecTransfer',
  'settingsSecStorage',
  'settingsSecAccount',
  'settingsClose',
  'prefsDisplayGroup',
  'fontFamilyLabel',
  'fontSizeLabel',
  'fontLeadingLabel',
  'fontPreviewText',
  'fontHint',
  'themeLabel',
  'reviewReminderLabel',
  'dataExportTitle',
  'accountPasswordGroup',
  'captureDropImage',
  'captureImageProcessing',
  'captureRemoveImage',
  'scCapture',
  'scCaptureDesc',
  'scCaptureConflict',
  'pwaInstallTitle',
  'pwaInstallButton',
  'searchRecent',
  'searchClearRecent',
  'searchSortLabel',
  'searchSortRelevance',
  'searchSortTime',
  'searchPinyinTip',
  'topicsTitle',
  'topicSave',
  'topicNameLabel',
  'topicNameEmpty',
  'topicDuplicate',
  'topicRenameTitle',
  'topicDelete',
  'topicMore',
  'topicEmpty',
  'topicMissing',
  'navWeekly',
  'weeklyTitle',
  'weeklyEmpty',
  'weeklyWeekEmpty',
  'weeklyStatNotes',
  'weeklyStatNotesPast',
  'weeklyStatChars',
  'weeklyStatDays',
  'weeklyHeatTitle',
  'weeklyHeatHint',
  'weeklyTagsTitle',
  'weeklyPicksTitle',
  'weeklyAllTitle',
  'weeklyReviewLabel',
  'weeklyPrev',
  'weeklyNext',
  'weeklyBackCurrent',
  'weeklyPicker',
  'weeklyPickerHint',
  'weeklyNavLabel',
  'weeklyEmptyPrev',
  'weeklyEmptyNext',
  'navConflicts',
  'conflictTitle',
  'conflictEmpty',
  'conflictChooseLeft',
  'conflictChooseRight',
  'conflictMerge',
  'conflictMergeConfirm',
  'confirmDeleteYes',
  'trashExpired',
  'tagExportMarkdown',
  'tagExportFailed',
  'reviewRhythmLabel',
  'reviewRhythmDesc',
  'reviewStageLabel',
  'reviewPrev',
  'reviewNext',
  'reviewFinish',
  'reviewReplay',
  'reviewDoneTitle',
  'reviewDoneNext',
  'reviewDoneTags',
  'reviewEmptyNoNotes',
  'reviewEmptyScope',
  'apiTokensGroup',
  'apiTokenHint',
  'passkeyGroup',
  'passkeyLoginButton',
  'captureVoiceButton',
  'captureVoiceFallback',
  'relatedButton',
  'relatedEmpty',
  'settingsSecChangelog',
  'settingsSecAbout',
  'aboutTagline',
  'aboutCheckButton',
  'aboutWebNote',
  'aboutHomepageTitle',
  'updateIndicatorAvailable',
  'updateIndicatorInstalling',
  'updateIndicatorReady',
  'updateIndicatorFailed',
  'updateBackgroundHint',
  'updateDownload',
  'updateLater',
  'updateRestart',
  'updateRetry',
  'updateNextLaunch',
  'updateCancel',
  'updateCancelling',
  'updateInstallingDesc',
  'updateNotesTitle',
  'updateNotesCollapse',
  'updateInstalledDesc',
  'updateInstalledDismiss',
  'updateErrNetwork',
  'updateErrSignature',
  'updateErrPermission',
  'updateErrDisk',
  'updateErrBusy',
  'updateErrUnsupported',
  'updateErrInstall',
  'updateErrUnknown',
  'changelogGroup',
  'changelogCurrent',
  'sideHeatHint',
  'dateFilterLabel',
  'dateFilterClear',
  'dateFilterEmpty',
  'dateFilterEmptyHint',
  'dateFilterBack',
  'statsStreak',
  'statsNotesHint',
  'statsCharsHint',
  'statsMaxDay',
  'statsAvg',
  'statsMetricCount',
  'statsMetricChars',
  'statsYearPrev',
  'statsYearNext',
  'statsBackCurrent',
  'statsMonthTitle',
  'statsMaxDayCount',
  'statsMaxDayChars',
  'statsMonthActive',
  'statsMonthEmpty',
  'statsRhythm',
  'statsHourTitle',
  'statsWeekdayTitle',
  'statsLength',
  'statsLenLe50',
  'statsLenLe150',
  'statsLenLe300',
  'statsLenLe600',
  'statsLenGt600',
  'statsPeakEmpty',
  'statsEmpty',
  'statsPrevMonth',
  'statsNextMonth',
  'statsTrendLabel',
] as const;

describe('文案快照（copy.ts 是界面文案唯一来源）', () => {
  it('状态表要求的键全部存在且非空', () => {
    for (const key of REQUIRED_KEYS) {
      expect(typeof COPY[key], `missing copy key: ${key}`).toBe('string');
      expect(COPY[key].trim().length, `empty copy key: ${key}`).toBeGreaterThan(0);
    }
  });

  it('占位文案循环轮换且不超过输入框可读长度', () => {
    expect(PLACEHOLDERS.length).toBeGreaterThanOrEqual(3);
    expect(placeholderAt(0)).toBe(PLACEHOLDERS[0]);
    expect(placeholderAt(PLACEHOLDERS.length)).toBe(PLACEHOLDERS[0]);
    for (const p of PLACEHOLDERS) expect([...p].length).toBeLessThanOrEqual(24);
  });

  it('E9 不打扰：不存在「保存成功 / 同步成功」类成功提示文案', () => {
    const banned = ['保存成功', '同步成功', '已同步到云端', '记录成功'];
    for (const text of Object.values(COPY)) {
      for (const word of banned) expect(text.includes(word), `${word} in copy`).toBe(false);
    }
  });

  it('不使用技术错误码作为用户文案', () => {
    for (const text of Object.values(COPY)) {
      expect(/\b(ERR_[A-Z_]+|E_[A-Z_]{2,}|[45]\d\d)\b/.test(text), `technical wording in copy: ${text}`).toBe(false);
    }
  });

  it('热力日期文案：星期按本地日历计算，悬浮提示与 aria 区分有无记录与已筛选', () => {
    expect(dateWeekday('2026-12-21')).toBe('周一');
    expect(dateWeekday('2026-12-20')).toBe('周日');
    expect(heatCellTitle('2026-12-21', 2)).toBe('2026-12-21 · 2 张卡片');
    expect(heatCellTitle('2026-12-21', 0)).toBe('2026-12-21 · 没有记录');
    expect(heatCellTip('2026-12-21', 2, false)).toBe('2026-12-21 · 2 张卡片');
    expect(heatCellTip('2026-12-21', 2, true)).toBe('2026-12-21 · 2 张卡片 · 已筛选');
    expect(heatCellAria('2026-12-21', 0, false)).toContain('没有记录');
    expect(heatCellAria('2026-12-21', 2, true)).toContain('再按一下取消');
    expect(dateFilterSummary('2026-12-21', 2)).toBe('2026-12-21 周一 · 2 张卡片');
    expect(dateFilterSummary('2026-12-21', 0)).toBe('2026-12-21 周一 · 没有卡片');
    expect(dayFolioCount(3)).toBe('3 则');
  });

  it('统计文案模板：日期跨年补年份、峰值与汇总说人话', () => {
    expect(statsDateLabel('2026-12-18', new Date(2026, 11, 21).getTime())).toBe('12月18日');
    expect(statsDateLabel('2025-03-02', new Date(2026, 11, 21).getTime())).toBe('2025年3月2日');
    expect(statsStreakHint(0)).toBe('从今天开始');
    expect(statsStreakHint(12)).toBe('最长 12 天');
    expect(statsMaxDayHint('2026-12-18', new Date(2026, 11, 21).getTime())).toBe('发生在 12月18日');
    expect(statsMaxDayHint(null, 0)).toBe('还没有记录');
    expect(statsAvgHint(6179)).toBe('单日最多 6,179 字');
    expect(statsHeatSummary(1013, 198)).toBe('共 1,013 张 · 活跃 198 天');
    expect(statsYearTotal(100, 31639)).toBe('共 100 张 · 31,639 字');
    expect(statsMonthLabel(2026, 12)).toBe('2026年12月');
    expect(statsDayAria(12, 18, 5)).toContain('5 张卡片');
    expect(statsDayAria(12, 18, 0)).toContain('没有记录');
    expect(statsDayTip(12, 18, 5, 1200)).toBe('12月18日 · 5 张 · 1,200 字');
    expect(statsDayTip(12, 18, 0, 0)).toBe('12月18日 · 没有记录');
    expect(statsBarTip('11月', 2, 4)).toBe('11月 · 2 张 · 4 字');
    expect(statsBarTip('11月', 0, 0)).toBe('11月 · 没有记录');
    expect(statsHourPeak(21, 30)).toBe('最常在 21 点记录 · 30 张');
    expect(statsWeekdayPeak('周二', 12)).toBe('最常在周二记录 · 12 张');
    expect(statsLengthMeta(3, 4)).toBe('3 张 · 75%');
    expect(statsLengthMeta(0, 0)).toBe('0 张');
    expect(statsMonthDaysLabel(2026, 12)).toBe('2026年12月每日记录');
    expect(statsHourTip(21, 30)).toBe('21 点 · 30 张');
    expect(statsWeekdayTip('周二', 12)).toBe('周二 · 12 张');
  });

  it('每周回顾文案模板：周相对标签、选周、统计提示与热力日提示随周切换', () => {
    expect(weeklySubtitle('12月14日 – 12月20日', '上周')).toBe('12月14日 – 12月20日 · 周一至周日 · 上周');
    expect(weeklySubtitle('12月14日 – 12月20日')).toBe('12月14日 – 12月20日 · 周一至周日');
    expect(weeklyRelativeLabel(0)).toBe('本周');
    expect(weeklyRelativeLabel(-1)).toBe('本周');
    expect(weeklyRelativeLabel(1)).toBe('上周');
    expect(weeklyRelativeLabel(3)).toBe('3 周前');
    expect(weeklyPickerLabel('上周')).toBe('选择周：上周');
    expect(weeklyPickerMeta('上周', 7)).toBe('上周 · 7 张');
    expect(weeklyPickerMeta('3 周前', 0)).toBe('3 周前 · 没有卡片');
    expect(weeklyPicksHint(2)).toBe('这一周的 2 张卡片');
    expect(weeklyPicksHint(7)).toBe('从这一周 7 张卡片里抽 3 张重读');
    expect(weeklyAllTab(7)).toBe('全部 7 张');
    expect(weeklyAllHint(7)).toBe('这一周写下的 7 张卡片，按时间倒序');
    expect(weeklyNotesHint(12)).toBe('上周 12 张');
    expect(weeklyNotesHint(0)).toBe('上周没有记录');
    expect(weeklyNotesHint(4, false)).toBe('前一周 4 张');
    expect(weeklyNotesHint(0, false)).toBe('前一周没有记录');
    expect(weeklyCharsHint(1280)).toBe('平均每条 1,280 字');
    expect(weeklyPeakDayHint('周三', 4)).toBe('最多 周三 · 4 张');
    expect(weeklyTopTagHint('读书')).toBe('最常用 #读书');
    expect(weeklyTagsMeta(8, 5)).toBe('共 8 个标签，显示前 5 个');
    expect(weeklyTagsMeta(3, 3)).toBe('共 3 个标签');
    expect(weeklyDayLabel('2026-12-21', '周一', 7)).toBe('2026-12-21 周一 · 7 张卡片');
    expect(weeklyDayLabel('2026-12-21', '周一', 0)).toBe('2026-12-21 周一 · 没有记录');
    expect(weeklyDayFutureLabel('2026-12-26', '周六')).toBe('2026-12-26 周六 · 还没到');
    expect(weeklyDayAction('2026-12-21', '周一')).toBe('2026-12-21 周一，点按查看当天卡片');
  });

  it('桌面端更新文案：进度摘要自动省略未知项、错误按分类给建议、展开按钮带条数', () => {
    expect(updateBytesLabel(0)).toBe('0 B');
    expect(updateBytesLabel(1536)).toBe('2 KB');
    expect(updateBytesLabel(12 * 1024 * 1024)).toBe('12.0 MB');
    expect(updateBytesLabel(1.5 * 1024 ** 3)).toBe('1.5 GB');
    expect(updateSizeLabel(5 * 1024 * 1024, null)).toBe('已下载 5.0 MB');
    expect(updateSizeLabel(5 * 1024 * 1024, 20 * 1024 * 1024)).toBe('5.0 MB / 20.0 MB');
    expect(updateSpeedLabel(null)).toBe('');
    expect(updateSpeedLabel(0)).toBe('');
    expect(updateSpeedLabel(2.5 * 1024 * 1024)).toBe('2.5 MB/s');
    expect(updateEtaLabel(null)).toBe('');
    expect(updateEtaLabel(0)).toBe('即将完成');
    expect(updateEtaLabel(8.2)).toBe('还剩 9 秒');
    expect(updateEtaLabel(60)).toBe('还剩 1 分钟');
    expect(updateEtaLabel(80)).toBe('还剩 1 分 20 秒');
    expect(updateProgressSummary(45, 12.4 * 1024 ** 2, 26.8 * 1024 ** 2, 2.1 * 1024 ** 2, 8)).toBe(
      '45% · 12.4 MB / 26.8 MB · 2.1 MB/s · 还剩 8 秒',
    );
    expect(updateProgressSummary(null, 1024, null, null, null)).toBe('已下载 1 KB');
    expect(updateProgressAria(45, 12.4 * 1024 ** 2, 26.8 * 1024 ** 2)).toBe('45%，已下载 12.4 MB，共 26.8 MB');
    expect(updateProgressAria(null, 1024, null)).toBe('已下载 1 KB');
    expect(updateDownloadingBadge(null)).toBe('下载中…');
    expect(updateDownloadingBadge(42)).toBe('下载中 42%');
    expect(updateDownloadingBadge(0)).toBe('下载中 0%');
    expect(updateDownloadingTitle('0.2.0')).toBe('正在下载新版本 v0.2.0');
    expect(updateErrorDesc('check', 'network')).toBe(COPY.aboutCheckUnknownDesc);
    expect(updateErrorDesc('check', 'unsupported')).toBe(COPY.updateErrUnsupported);
    expect(updateErrorDesc('download', 'permission')).toBe(COPY.updateErrPermission);
    expect(updateErrorDesc('download', 'signature')).toBe(COPY.updateErrSignature);
    expect(updateErrorDesc('download', 'disk')).toBe(COPY.updateErrDisk);
    expect(updateErrorDesc('download', 'network')).toBe(COPY.updateErrNetwork);
    expect(updateErrorDesc('download', 'install')).toBe(COPY.updateErrInstall);
    expect(updateErrorDesc('download', 'busy')).toBe(COPY.updateErrBusy);
    expect(updateErrorDesc('download', 'mystery')).toBe(COPY.updateErrUnknown);
    expect(updateNotesMore(4)).toBe('展开其余 4 条');
  });
});

describe('全部笔记分类筛选文案', () => {
  it('全部笔记入口、分类标签与筛选条摘要', () => {
    expect(COPY.navAll).toBe('全部笔记');
    expect(categoryLabel('untagged')).toBe('无标签');
    expect(categoryLabel('has-image')).toBe('有图片');
    expect(categoryLabel('has-link')).toBe('有链接');
    expect(COPY.dateFilterBack).toBe('回到全部笔记');
  });
});

describe('原图查看器文案', () => {
  it('多图切换、缩放、旋转与还原文案齐备', () => {
    expect(COPY.imageViewerLabel).toBe('查看原图');
    expect(COPY.imageLightboxClose).toBe('关闭原图');
    expect(COPY.imageViewerPrev).toBe('上一张');
    expect(COPY.imageViewerNext).toBe('下一张');
    expect(COPY.imageViewerZoomIn).toBe('放大');
    expect(COPY.imageViewerZoomOut).toBe('缩小');
    expect(COPY.imageViewerRotate).toBe('旋转');
    expect(COPY.imageViewerReset).toBe('还原');
    expect(COPY.imageViewerToolbar).toBe('图片操作');
    expect(imageCounterLabel(1, 3)).toBe('1 / 3');
  });
});
