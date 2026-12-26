import { describe, expect, it } from 'vitest';
import { COPY } from './copy.ts';
import { DOCS_COPY } from './docsCopy.ts';
import { DOCS_NAV_COPY } from './docsNavCopy.ts';

const REQUIRED = [
  'docsUnnamed',
  'docsWordCount',
  'docsMissingTitle',
  'docsDeletedTitle',
  'docsKbMissingTitle',
  'docsBackHome',
  'docsOverviewTitle',
  'docsSectionCountLabel',
  'docsLatestLabel',
  'docsKbFirstDocHint',
  'docsTimeJustNow',
  'docsTimeMinutesAgo',
  'docsTimeHoursAgo',
  'docsTimeDaysAgo',
  'docsFilterLabel',
  'docsFilterPlaceholder',
  'docsFilterEmpty',
  'docsFilterClear',
  'docsNewKb',
  'docsPinnedGroup',
  'docsAllGroup',
  'docsKbPinnedToggle',
  'docsKbWordsInfoLabel',
  'docsKbWordsInfo',
  'docsKbDirExpand',
  'docsKbDirCollapse',
  'docsKbActions',
  'docsToolbarStyleLabel',
  'docsToolbarStyleButton',
  'docsToolbarParagraph',
  'docsUnderline',
  'docsClearFormat',
  'docsTextColor',
  'docsTextBg',
  'docsColorPanelLabel',
  'docsColorDefault',
  'docsColorNone',
  'docsColorGray',
  'docsColorButtonLabel',
  'docsColorCustom',
  'docsColorSwatch',
  'docsMyColors',
  'docsRestoreDefault',
  'docsKbDocCount',
  'docsKbUpdatedAt',
  'docsKbEmptyTitle',
  'docsKbEmptyBody',
  'docsKbDeleteConfirm',
  'docsKbDeletedToast',
  'docsUndo',
  'docsKbCreateTitle',
  'docsKbEditTitle',
  'docsKbNameLabel',
  'docsKbDescLabel',
  'docsKbNameRequired',
  'docsCreate',
  'docsSave',
  'docsCancel',
  'docsConfirmDelete',
  'docsDelete',
  'docsBackToOverview',
  'docsKbSwitcher',
  'docsKbSearchLabel',
  'docsKbSearchEmpty',
  'docsNewDoc',
  'docsNewMenuLabel',
  'docsImportMarkdown',
  'docsImportDone',
  'docsImportNone',
  'docsImportSkippedPrefix',
  'docsImportSkipType',
  'docsImportSkipEncoding',
  'docsImportSkipTooLarge',
  'docsImportFailed',
  'docsNewChildDoc',
  'docsKbNavHome',
  'docsKbNavToc',
  'docsAllDocs',
  'docsRailLabel',
  'docsTreeLabel',
  'docsTreeEmpty',
  'docsLocateCurrent',
  'docsCollapseAll',
  'docsExpandAll',
  'docsTreeMove',
  'docsTreeCopyLink',
  'docsTreeDeleteConfirm',
  'docsLinkCopied',
  'docsLinkCopyFailed',
  'docsMoved',
  'docsEdit',
  'docsFinishEdit',
  'docsSourceMode',
  'docsFindPlaceholder',
  'docsReplaceAll',
  'docsSlashMenuLabel',
  'docsInsertLink',
  'docsHistoryTitle',
  'docsHistoryRestore',
  'docsHistoryCopy',
  'docsHistoryEmpty',
  'docsFocusMode',
  'docsExitFocus',
  'docsTypewriter',
  'docsInsertImage',
  'docsImageUploadFailed',
  'docsImageRetry',
  'docsKbHomeStats',
  'docsKbRecentTitle',
  'docsTocTitle',
  'docsTocSummary',
  'docsTocEmpty',
  'docsBreadcrumbLabel',
  'docsConflictNotice',
  'docsMoveTitle',
  'docsMoveKbLabel',
  'docsMoveParentLabel',
  'docsMoveRootOption',
  'docsMoveConfirm',
  'docsMoveRejectSelf',
  'docsMoveRejectDescendant',
  'docsMoveRejectDepth',
  'docsMoveRejectMissing',
  'docsMoveNoChange',
  'docsDocIconLabel',
  'docsDocIconAdd',
  'docsDocIconChange',
  'docsViewToggleLabel',
  'docsKbContinueReadingLabel',
  'docsOutlineBackTop',
  'docsEditorPlaceholder',
  'trashDocsSection',
  'trashDocsKbCount',
  'trashDocsRestoreKb',
  'trashDocsDeleteForeverKb',
  'trashDocsConfirmKb',
  'trashDocsDeletedAt',
] as const;

const SAMPLE_ARGS = ['示例', 3, 12, '2026-12-24 10:00'] as const;

describe('知识库文案（M67-01 / M68-01）', () => {
  it('阅读、总览、知识库页、树与回收站分组所需文案键齐全', () => {
    for (const key of REQUIRED) {
      expect(DOCS_COPY[key], key).toBeDefined();
    }
  });

  it('函数文案返回非空文本且不含 undefined / NaN / 技术错误码', () => {
    const banned = /undefined|NaN|ERR_|TypeError|undefined/;
    for (const [key, value] of Object.entries(DOCS_COPY)) {
      if (typeof value !== 'function') {
        expect(value.length, key).toBeGreaterThan(0);
        continue;
      }
      const text = (value as (...args: unknown[]) => string)(...SAMPLE_ARGS);
      expect(typeof text, key).toBe('string');
      expect(text.length, key).toBeGreaterThan(0);
      expect(banned.test(text), `${key} → ${text}`).toBe(false);
    }
  });

  it('侧栏知识库入口文案单独放 docsNavCopy，不并入首屏 COPY', () => {
    expect(DOCS_NAV_COPY.navDocs).toBe('知识库');
    expect('navDocs' in COPY).toBe(false);
  });
});