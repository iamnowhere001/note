/** 体验守卫 E4 / E9：文案键快照 + 不打扰（禁止成功类 Toast 文案） */
import { describe, expect, it } from 'vitest';
import { COPY, PLACEHOLDERS, dateFilterSummary, dateWeekday, heatCellAria, heatCellTip, heatCellTitle, placeholderAt } from './copy.ts';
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
  'settingsSecShortcuts',
  'settingsSecSync',
  'settingsSecReview',
  'settingsSecData',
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
  'weeklyStatNotes',
  'weeklyStatDays',
  'weeklyHeatTitle',
  'weeklyTagsTitle',
  'weeklyPicksTitle',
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
  'updateDownload',
  'updateLater',
  'updateRestart',
  'updateRetry',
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
});
