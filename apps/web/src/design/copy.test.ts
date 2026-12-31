/** 体验守卫 E4 / E9：文案键快照 + 不打扰（禁止成功类 Toast 文案） */
import { describe, expect, it } from 'vitest';
import {
  COPY,
  PLACEHOLDERS,
  categoryLabel,
  composerCountShort,
  composerDailyAria,
  composerHintFor,
  imageCounterLabel,
  dateFilterSummary,
  dateWeekday,
  dayFolioCount,
  heatCellAria,
  heatCellTip,
  heatCellTitle,
  learnBridgeCount,
  learnBridgeMore,
  learnCheckInsight,
  learnCheckLastSummary,
  learnCheckPercent,
  learnCheckProgress,
  learnCheckQuestionMeta,
  learnCheckReadFirst,
  learnCheckTakenAt,
  learnDotsAria,
  foundationGroupLine,
  sectionDeepCount,
  sectionDeepKicker,
  sectionDeepLayerNo,
  sectionDeepTitle,
  foundationReadLabel,
  foundationSectionLabel,
  learnKicker,
  learnLessonMeta,
  learnMinutes,
  learnPracticeMeta,
  learnPracticeTime,
  learnProgressSummary,
  learnReadMeta,
  placeholderAt,
  toolDocMeta,
  toolKicker,
  toolsGroupCount,
  toolsRelatedBack,
  toolsSectionRead,
  toolsStats,
  toolsSearchCount,
  toolsWriteHint,
  updateBytesLabel,
  updateDownloadingBadge,
  updateDownloadingTitle,
  updateErrorDesc,
  updateEtaLabel,
  updateNotesMore,
  updateProgressAria,
  updateProgressSummary,
  updateRestartTip,
  updateSizeLabel,
  updateSpeedLabel,
  reviewReasonAbsence,
  reviewReasonWeeklyTag,
  deskAgeLabel,
  SEARCH_OLD_COPY,
  searchTagChip,
  INBOX_COPY,
  inboxCountLabel,
  inboxMoreLabel,
} from './copy.ts';
import {
  annotAboutMeta,
  annotLensSuffix,
  annotPreviewBody,
  annotPreviewTitle,
  annotTimeLabel,
  annotWeeklyPreviewBody,
} from './annotationCopy.ts';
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
  trashClearConfirmText,
  trashLedgerText,
} from './copyTemplates.ts';
import {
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
  weeklyRestNote,
  weeklySlipEnd,
  weeklySlipMonth,
  weeklyStory,
  weeklySubtitle,
  weeklyTagsMeta,
  weeklyTopTagHint,
} from './weeklyCopy.ts';
import {
  walkClueLead,
  walkCoverFacts,
  walkMuseDefaults,
  walkMuseNumber,
  walkMuseOldNote,
  walkMusePair,
  walkMuseQuestion,
  walkMuseSharedClue,
  walkMuseSharedTag,
  walkMuseShort,
  walkPercentLabel,
  walkStepLabel,
  walkSummaryLine,
  walkTrailDate,
  walkTrailLink,
  walkTrailNodeLabel,
} from './walkCopy.ts';

const REQUIRED_KEYS = [
  'appName',
  'emptyFirst',
  'emptyImportLink',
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
  'navLearn',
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
  'composerDailyKicker',
  'composerDailyFill',
  'composerDailyUsed',
  'mentionPickerLabel',
  'mentionOpen',
  'mentionUntitled',
  'docMentionOpen',
  'docMentionUntitled',
  'docMentionMissing',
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
  'settingsClose',
  'prefsDisplayGroup',
  'fontFamilyLabel',
  'fontSizeLabel',
  'fontLeadingLabel',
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
  'weeklyFolioLabel',
  'weeklyStoryKicker',
  'weeklySealLabel',
  'weeklyPicksStable',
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
  'captureVoiceButton',
  'captureVoiceFallback',
  'relatedButton',
  'relatedEmpty',
  'settingsSecChangelog',
  'settingsSecAbout',
  'aboutTagline',
  'aboutCheckButton',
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
  'walkCoverTitle',
  'walkModeTrace',
  'walkModeDrift',
  'walkFinish',
  'walkAgain',
  'walkMuseLocal',
  'walkMuseAi',
  'walkDeadEnd',
  'walkEmptyScope',
  'walkGuideSettingTitle',
  'annotAsk',
  'annotView',
  'annotAgain',
  'annotBadge',
  'annotShowLocal',
  'annotBackAi',
  'annotSilence',
  'annotPair',
  'annotWeekly',
  'annotWeeklyNote',
  'annotWeeklyAgain',
  'annotWeeklySilence',
  'annotLens',
  'annotLensAsk',
  'annotLensBlind',
  'annotLensAction',
  'annotLensConnect',
  'annotAboutTitle',
  'annotAbout1',
  'annotAbout2',
  'annotAbout3',
  'annotClearOne',
  'annotPreviewSend',
  'annotPreviewCancel',
  'annotRetry',
  'annotSettingsNote',
] as const;

describe('文案快照（copy.ts 是界面文案唯一来源）', () => {
  it('批注文案模板：预览说清发送对象与片段，关于批注给出模型与相对时间', () => {
    expect(annotPreviewTitle('DeepSeek', 'deepseek-flash')).toBe('会发送给 DeepSeek（deepseek-flash）：');
    expect(annotPreviewTitle('DeepSeek', 'deepseek-flash', annotLensSuffix('blindspot'))).toBe(
      '会发送给 DeepSeek（deepseek-flash） · 盲点视角：',
    );
    expect(annotLensSuffix('ask')).toBe('');
    expect(annotPreviewBody({ chars: 320, hasPrev: true, clues: 2 })).toBe(
      '这条笔记（约 320 字）、上一条片段、共享线索 2 条',
    );
    expect(annotPreviewBody({ chars: 18, hasPrev: false, clues: 0 })).toBe('这条笔记（约 18 字）');
    expect(annotPreviewBody({ chars: 800, hasPrev: false, clues: 2, pairChars: 640, relation: 68 })).toBe(
      '这条笔记（约 800 字）、另一条笔记（约 640 字）、共同标签 2 个、相关度 68%',
    );
    const now = 1_000_000_000;
    expect(annotTimeLabel(now - 10_000, now)).toBe('刚刚');
    expect(annotTimeLabel(now - 3 * 60_000, now)).toBe('3 分钟前');
    expect(annotTimeLabel(now - 2 * 3_600_000, now)).toBe('2 小时前');
    expect(annotTimeLabel(now - 3 * 86_400_000, now)).toBe('3 天前');
    expect(annotAboutMeta('deepseek-flash', now - 10_000, now)).toBe('本次：deepseek-flash · 刚刚');
    expect(annotAboutMeta(null, now, now)).toBe('本次：未知模型 · 刚刚');
    expect(annotWeeklyPreviewBody({ total: 12, cards: 8, tags: 3, cardMax: 160 })).toBe(
      '这一周 12 条笔记中按时间取 8 条片段（每条不超过 160 字）、常写标签 3 个',
    );
    expect(annotWeeklyPreviewBody({ total: 4, cards: 4, tags: 0, cardMax: 160 })).toBe(
      '这一周的 4 条笔记片段（每条不超过 160 字）',
    );
  });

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

  it('回收站清空确认文案带数量且说明不可恢复', () => {
    expect(trashClearConfirmText(3)).toBe('确定清空回收站中的 3 条笔记吗？清空后不可恢复。');
    expect(trashClearConfirmText({ notes: 1, docs: 1 })).toBe(
      '确定清空回收站中的 1 条笔记、1 篇文档吗？清空后不可恢复。',
    );
    expect(trashClearConfirmText({ notes: 0, docs: 2, kbs: 1 })).toBe(
      '确定清空回收站中的 2 篇文档、1 个知识库吗？清空后不可恢复。',
    );
    expect(trashLedgerText({ notes: 2, docs: 1, kbs: 1 })).toBe('待清理：2 条笔记、1 篇文档、1 个知识库');
  });

  it('输入台今日一问：芯片文案与无障碍说明包含问题原文', () => {
    expect(COPY.composerDailyKicker).toBe('今日一问');
    expect(COPY.composerDailyFill).toBe('填入');
    expect(COPY.composerDailyUsed).toBe('已填入');
    expect(COPY.emptyImportLink).toBe('已有 flomo / 备份？去导入');
    expect(composerDailyAria('今天哪一刻，让你停下来想了一会儿？')).toBe(
      '今日一问：今天哪一刻，让你停下来想了一会儿？，填入输入台',
    );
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
    expect(heatCellTitle('2026-12-21', 2)).toBe('2026-12-21 · 2 条笔记');
    expect(heatCellTitle('2026-12-21', 0)).toBe('2026-12-21 · 没有记录');
    expect(heatCellTip('2026-12-21', 2, false)).toBe('2026-12-21 · 2 条笔记');
    expect(heatCellTip('2026-12-21', 2, true)).toBe('2026-12-21 · 2 条笔记 · 已筛选');
    expect(heatCellAria('2026-12-21', 0, false)).toBe('2026-12-21 周一，没有记录，不可筛选');
    expect(heatCellAria('2026-12-21', 2, true)).toContain('再按一下取消');
    expect(dateFilterSummary('2026-12-21', 2)).toBe('2026-12-21 周一 · 2 条笔记');
    expect(dateFilterSummary('2026-12-21', 0)).toBe('2026-12-21 周一 · 没有笔记');
    expect(dayFolioCount(3)).toBe('3 则');
  });

  it('统计文案模板：日期跨年补年份、峰值与汇总说人话', () => {
    expect(statsDateLabel('2026-12-18', new Date(2026, 11, 21).getTime())).toBe('12月18日');
    expect(statsDateLabel('2025-03-02', new Date(2026, 11, 21).getTime())).toBe('2025年3月2日');
    expect(statsStreakHint(0)).toBe('从今天开始');
    expect(statsStreakHint(12)).toBe('最长 12 天');
    expect(statsMaxDayHint('2026-12-18', new Date(2026, 11, 21).getTime())).toBe('发生在 12月18日');
    expect(statsMaxDayHint(null, 0)).toBe('还没有记录');
    expect(statsAvgHint()).toBe('按笔记正文去空白计');
    expect(statsHeatSummary(1013, 198)).toBe('共 1,013 条 · 活跃 198 天');
    expect(statsYearTotal(100, 31639)).toBe('共 100 条 · 31,639 字');
    expect(statsMonthLabel(2026, 12)).toBe('2026年12月');
    expect(statsDayAria(12, 18, 5)).toContain('5 条笔记');
    expect(statsDayAria(12, 18, 0)).toContain('没有记录');
    expect(statsDayTip(12, 18, 5, 1200)).toBe('12月18日 · 5 条 · 1,200 字');
    expect(statsDayTip(12, 18, 0, 0)).toBe('12月18日 · 没有记录');
    expect(statsBarTip('11月', 2, 4)).toBe('11月 · 2 条 · 4 字');
    expect(statsBarTip('11月', 0, 0)).toBe('11月 · 没有记录');
    expect(statsHourPeak(21, 30)).toBe('最常在 21 点记录 · 30 条');
    expect(statsWeekdayPeak('周二', 12)).toBe('最常在周二记录 · 12 条');
    expect(statsLengthMeta(3, 4)).toBe('3 条 · 75%');
    expect(statsLengthMeta(0, 0)).toBe('0 条');
    expect(statsMonthDaysLabel(2026, 12)).toBe('2026年12月每日记录');
    expect(statsHourTip(21, 30)).toBe('21 点 · 30 条');
    expect(statsWeekdayTip('周二', 12)).toBe('周二 · 12 条');
  });

  it('每周回顾文案模板：周相对标签、选周、统计提示与热力日提示随周切换', () => {
    expect(weeklySubtitle('12月14日 – 12月20日', '上周')).toBe('12月14日 – 12月20日 · 周一至周日 · 上周');
    expect(weeklySubtitle('12月14日 – 12月20日')).toBe('12月14日 – 12月20日 · 周一至周日');
    expect(weeklyRelativeLabel(0)).toBe('本周');
    expect(weeklyRelativeLabel(-1)).toBe('本周');
    expect(weeklyRelativeLabel(1)).toBe('上周');
    expect(weeklyRelativeLabel(3)).toBe('3 周前');
    expect(weeklyPickerLabel('上周')).toBe('选择周：上周');
    expect(weeklyPickerMeta('上周', 7)).toBe('上周 · 7 条');
    expect(weeklyPickerMeta('3 周前', 0)).toBe('3 周前 · 没有笔记');
    expect(weeklyPicksHint(2)).toBe('这一周的 2 条笔记');
    expect(weeklyPicksHint(7)).toBe('从这一周 7 条笔记里抽 3 条重读');
    expect(weeklyAllTab(7)).toBe('全部 7 条');
    expect(weeklyAllHint(7)).toBe('这一周写下的 7 条笔记，按时间倒序');
    expect(weeklyNotesHint(12)).toBe('上周 12 条');
    expect(weeklyNotesHint(0)).toBe('上周没有记录');
    expect(weeklyNotesHint(4, false)).toBe('前一周 4 条');
    expect(weeklyNotesHint(0, false)).toBe('前一周没有记录');
    expect(weeklyCharsHint(1280)).toBe('平均每条 1,280 字');
    expect(weeklyPeakDayHint('周三', 4)).toBe('周三最多 · 4 条');
    expect(weeklyTopTagHint('读书')).toBe('最常用 #读书');
    expect(weeklyTagsMeta(8, 5)).toBe('共 8 个标签，显示前 5 个');
    expect(weeklyTagsMeta(3, 3)).toBe('共 3 个标签');
    expect(weeklyDayLabel('2026-12-21', '周一', 7)).toBe('2026-12-21 周一 · 7 条笔记');
    expect(weeklyDayLabel('2026-12-21', '周一', 0)).toBe('2026-12-21 周一 · 没有记录');
    expect(weeklyDayFutureLabel('2026-12-26', '周六')).toBe('2026-12-26 周六 · 还没到');
    expect(weeklyDayAction('2026-12-21', '周一')).toBe('2026-12-21 周一，点击查看当天笔记');
  });

  it('随机漫步文案模板：封面事实、线索条、相关度、足迹日期与连线、小结与沿途一问', () => {
    expect(walkCoverFacts(128, 312)).toBe('可漫步 128 条 · 最早的一条写于 312 天前');
    expect(walkCoverFacts(2, 0)).toBe('可漫步 2 条 · 都是今天写下的');
    expect(walkStepLabel(3)).toBe('第 3 步');
    expect(walkPercentLabel(42)).toBe('相关度 42%');
    expect(walkClueLead('start', 128)).toBe('起点 · 从 128 条笔记里随机翻开了这一条');
    expect(walkClueLead('drift', 5)).toContain('随缘');
    expect(walkClueLead('trace', 5)).toBe('循迹 · 从上一条走到这里');
    const now = new Date(2026, 11, 22, 12).getTime();
    expect(walkTrailDate(new Date(2026, 1, 20, 10).getTime(), now)).toBe('02-20');
    expect(walkTrailDate(new Date(2025, 3, 9, 10).getTime(), now)).toBe('2025-04-09');
    expect(walkTrailLink('trace', 0.827)).toBe('83%');
    expect(walkTrailLink('drift', null)).toBe('随缘');
    expect(walkTrailLink('start', null)).toBe('');
    expect(walkTrailNodeLabel(2, '02-20', false)).toContain('回到这一步');
    expect(walkTrailNodeLabel(2, '02-20', true)).toContain('当前');
    expect(walkSummaryLine(6, 312)).toBe('走过 6 步，最远回到 312 天前。');
    expect(walkSummaryLine(2, 0)).toContain('都是今天');
    expect(walkMuseSharedClue('上下文')).toContain('「上下文」');
    expect(walkMuseSharedTag('产品')).toContain('#产品');
    expect(walkMuseQuestion(45)).toContain('45 天');
    expect(walkMuseQuestion(2)).toContain('有答案了吗');
    expect(walkMuseOldNote(200)).toContain('200 天');
    expect(walkMuseShort()).toContain('展开三句');
    expect(walkMuseNumber()).toContain('数字');
    expect(walkMusePair()).toContain('前后两条');
    expect(walkMuseDefaults().length).toBeGreaterThanOrEqual(3);
  });

  it('回顾来由与完成页关系小结文案：来由一行说人话，完成页三格标签齐全', () => {
    expect(reviewReasonAbsence(46)).toBe('46 天没见');
    expect(reviewReasonWeeklyTag('思考')).toBe('和本周 #思考 相邻');
    for (const key of ['reviewDoneReencounter', 'reviewDoneReplied', 'reviewDoneQuestions'] as const) {
      expect(COPY[key].length).toBeGreaterThan(0);
    }
  });

  it('搜索第二条路文案：翻一张旧笺、标签 / 主题出口与旧笺动作齐备', () => {
    expect(COPY.searchRecoverOld).toBe('翻一张旧笺');
    expect(COPY.searchRecoverTags).toBe('从标签里找');
    expect(COPY.searchRecoverTopics).toBe('从主题里找');
    expect(searchTagChip('读书')).toBe('#读书');
    for (const key of ['label', 'read', 'reply', 'shuffle', 'replyDone'] as const) {
      expect(SEARCH_OLD_COPY[key].length).toBeGreaterThan(0);
    }
  });

  it('问句信箱：收起行与展开后的计数模板、四种来源标签齐全', () => {
    expect(inboxCountLabel(3)).toBe('未答 3 问');
    expect(inboxCountLabel(12)).toBe('未答 12 问');
    expect(inboxMoreLabel(4)).toContain('4');
    expect(inboxMoreLabel(4)).toContain('还有');
    for (const key of [
      'title',
      'sourceMemo',
      'sourceAnnotation',
      'sourceWeekly',
      'sourceDaily',
      'empty',
      'prefill',
      'replied',
    ] as const) {
      expect(INBOX_COPY[key].length).toBeGreaterThan(0);
    }
    expect(
      new Set([INBOX_COPY.sourceMemo, INBOX_COPY.sourceAnnotation, INBOX_COPY.sourceWeekly, INBOX_COPY.sourceDaily])
        .size,
    ).toBe(4);
  });

  it('桌边旧笺年龄文案：60 天内按天、一年内按月、再往上按年；今天与负数兜底', () => {
    expect(deskAgeLabel(0)).toBe('今天');
    expect(deskAgeLabel(-3)).toBe('今天');
    expect(deskAgeLabel(7)).toBe('7 天前');
    expect(deskAgeLabel(59)).toBe('59 天前');
    expect(deskAgeLabel(60)).toBe('2 个月前');
    expect(deskAgeLabel(364)).toBe('12 个月前');
    expect(deskAgeLabel(365)).toBe('1 年前');
    expect(deskAgeLabel(730)).toBe('2 年前');
  });

  it('每周回顾周记模板：人话首句覆盖满勤/单日/多日，留白提示温和，周签支持跨月', () => {
    expect(weeklyStory(0, null)).toBe('这一周还没有动笔。');
    expect(weeklyStory(7, '周一')).toBe('这一周你每天都动笔，周一写得最多。');
    expect(weeklyStory(7, null)).toBe('这一周你每天都动笔。');
    expect(weeklyStory(1, '周二')).toBe('这一周你只在周二动笔。');
    expect(weeklyStory(1, null)).toBe('这一周只有一天动笔。');
    expect(weeklyStory(4, '周四')).toBe('这一周你有 4 天动笔，周四写得最多。');
    expect(weeklyStory(4, null)).toBe('这一周你有 4 天动笔。');
    expect(weeklyRestNote(1)).toBe('另一天留白，也没关系。');
    expect(weeklyRestNote(3)).toBe('另外 3 天留白，也没关系。');
    expect(weeklySlipMonth(12)).toBe('12月');
    expect(weeklySlipEnd(false, 12, 20)).toBe('—20');
    expect(weeklySlipEnd(true, 1, 3)).toBe('—1.3');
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
    expect(updateRestartTip('0.2.18')).toBe('重启以升级到 0.2.18');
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

describe('学习模块文案模板', () => {
  it('进度、讲次、练习时长与体检文案说人话', () => {
    expect(COPY.navLearn).toBe('思维工具');
    expect(COPY.learnCoverTitle).toBe('学习 · 九讲');
    expect(COPY.learnQuote).toBe('我们塑造了工具，工具也塑造了我们。');
    expect(learnReadMeta(2, 9)).toBe('已读 2 / 9');
    expect(learnPracticeMeta(1, 9)).toBe('练过 1 / 9');
    expect(learnProgressSummary(2, 1, 9)).toBe('已读 2 / 9 · 练过 1 / 9');
    expect(learnLessonMeta(7, 9, 6)).toBe('第 7 / 9 讲 · 约 6 分钟');
    expect(learnKicker('卷三', '如何高效学习', 8)).toBe('卷三 · 如何高效学习 · 第 8 讲');
    expect(learnMinutes(7)).toBe('约 7 分钟');
    expect(learnPracticeTime(10)).toBe('10 分钟');
    expect(learnBridgeCount(3)).toBe('相关 3 条');
    expect(learnBridgeMore(7, 3)).toBe('共 7 条相关，先看最相关的 3 条');
    expect(learnCheckProgress(3, 9)).toBe('第 3 / 9 题');
    expect(learnCheckPercent(67)).toBe('67%');
    expect(learnDotsAria(8, 9, 3)).toBe('第 8 讲，共 9 讲，已读 3 讲');
    expect(learnCheckTakenAt('12月22日 11:30')).toBe('测于 12月22日 11:30');
    expect(learnCheckQuestionMeta(3, '复习时，你更常怎么做？')).toBe('第 3 题 · 复习时，你更常怎么做？');
    expect(learnCheckReadFirst('自主支持')).toBe('先读 · 自主支持');
    expect(toolsStats(9, 99, 3)).toBe('9 个板块 · 99 个工具 · 已读 3 / 99');
    expect(toolsGroupCount(6)).toBe('6 个工具');
    expect(toolsSectionRead(1, 6)).toBe('已读 1 / 6');
    expect(COPY.toolsContinue).toBe('继续阅读');
    expect(COPY.toolsContinueRestart).toBe('从头再读');
    expect(toolsSearchCount(3)).toBe('找到 3 个工具');
    expect(COPY.toolsSearchEmpty.length).toBeGreaterThan(0);
    expect(COPY.toolsBackFoundation).toBe('返回地基');
    expect(COPY.toolsBackAtlas).toBe('返回板块脉络');
    expect(COPY.toolsAllSections).toBe('全部板块');
    expect(COPY.toolsCardNext).toBe('下一讲');
    expect(COPY.toolsCardDone).toBe('已读完');
    expect(COPY.toolsCollapse).toBe('收起');
    expect(COPY.toolsBookendsAria).toBe('卷首与尾声');
    expect(toolKicker({ kind: 'tool', no: 38, sectionOrdinal: '04', sectionName: '学习教育' })).toBe(
      '04 学习教育 · 第 38 讲',
    );
    expect(toolKicker({ kind: 'preface', no: 0, sectionOrdinal: '卷首', sectionName: '发刊词' })).toBe('卷首 · 发刊词');
    expect(toolKicker({ kind: 'epilogue', no: 100, sectionOrdinal: '卷尾', sectionName: '尾声' })).toBe('卷尾 · 尾声');
    expect(toolDocMeta(16, 6200)).toBe('约 16 分钟 · 约 6,200 字');
    expect(toolsWriteHint('思维工具/学习教育')).toBe('会加上「#思维工具/学习教育」标签；默认 7 天后进入每日回顾候选。');
    expect(toolsRelatedBack('认知负荷理论')).toBe('回到《认知负荷理论》');
    expect(
      learnCheckLastSummary([
        { label: '看透机制', percent: 33 },
        { label: '选对内容', percent: 44 },
        { label: '用对方法', percent: 56 },
      ]),
    ).toBe('上次画像：看透机制 33% · 选对内容 44% · 用对方法 56%');
  });

  it('基本世界观 · 地基：子类目、剖面与托举标签说人话', () => {
    expect(COPY.foundationTag).toBe('地基');
    expect(COPY.foundationTitle).toBe('基本世界观 · 地基');
    expect(COPY.foundationDesc).toBe('六条世界观如何搭成思维工具的地基');
    expect(COPY.foundationOpen).toBe('打开地基图');
    expect(COPY.foundationReadOriginal).toBe('去读原文');
    expect(foundationGroupLine('一条第一性原理', '所有推演从这里出发')).toBe('一条第一性原理 · 所有推演从这里出发');
    expect(foundationReadLabel('001', '叙事')).toBe('001 叙事');
    expect(foundationSectionLabel('02', '成长战略')).toBe('02 成长战略');
    expect(COPY.sectionDeepRowTitle).toBe('板块脉络');
    expect(COPY.sectionDeepOpen).toBe('看脉络');
    expect(COPY.sectionDeepDesc).toBe('把各讲接成一张图');
    expect(COPY.sectionDeepSkeletonLabel).toBe('板块骨架');
    expect(COPY.sectionDeepReadingLabel).toBe('按层读法');
    expect(COPY.sectionDeepQuestionsTitle).toBe('板块自检');
    expect(sectionDeepKicker('02', '成长战略')).toBe('02 成长战略 · 板块脉络');
    expect(sectionDeepTitle('成长战略')).toBe('成长战略 · 板块脉络');
    expect(sectionDeepCount(15)).toBe('15 讲 · 一张图');
    expect(sectionDeepLayerNo(0)).toBe('第 1 层');
  });

  it('主页面细节文案：字数带单位、快捷键随平台、回到顶部与拖图提示', () => {
    expect(composerCountShort(12)).toBe('12 字');
    expect(composerCountShort(0)).toBe('0 字');
    expect(composerHintFor('⌘')).toBe('⌘ Enter 记下 · Enter 换行');
    expect(composerHintFor('Ctrl')).toBe('Ctrl Enter 记下 · Enter 换行');
    expect(COPY.composerHint).toBe(composerHintFor('⌘'));
    expect(COPY.backTop).toBe('回到顶部');
    expect(COPY.composerDropImage).toBe('松开以添加图片');
  });

  it('学习体检画像一句话：全成形优先、全平说一样稳、否则点出底子与短板', () => {
    expect(learnCheckInsight({ label: '用对方法', score: 9 }, { label: '看透机制', score: 7 })).toBe(
      '三问都已经成形，挑最想再往前走一步的一讲读。',
    );
    expect(learnCheckInsight({ label: '用对方法', score: 6 }, { label: '看透机制', score: 6 })).toBe(
      '三问走得一样稳，从推荐的第一讲开始读就好。',
    );
    expect(learnCheckInsight({ label: '用对方法', score: 6 }, { label: '看透机制', score: 1 })).toBe(
      '你已经有底子的是「用对方法」，最值得先补的是「看透机制」。',
    );
  });
});
