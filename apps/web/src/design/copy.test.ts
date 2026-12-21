/** 体验守卫 E4 / E9：文案键快照 + 不打扰（禁止成功类 Toast 文案） */
import { describe, expect, it } from 'vitest';
import { COPY, PLACEHOLDERS, dateFilterSummary, dateWeekday, heatCellAria, heatCellTip, heatCellTitle, placeholderAt } from './copy.ts';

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
});
