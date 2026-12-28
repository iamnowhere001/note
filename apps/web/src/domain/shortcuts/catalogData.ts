/** 快捷键速查目录 · 数据（M85-01）：按场景分组的展示行、平台键位覆盖、搜索别名与场景清单。 */
import { COPY } from '../../design/copy.ts';
import type { DocsKeyIntent } from '../docs/keys.ts';

export type ShortcutPlatform = 'mac' | 'win';
export type ShortcutSceneId = 'all' | 'global' | 'composer' | 'search' | 'review' | 'docs' | 'desktop';
export type ShortcutGroupId = 'global' | 'composer' | 'search' | 'review' | 'docs-tree' | 'docs-read' | 'docs-edit' | 'desktop';

/** 键位令牌：mod = 主修饰键（mac ⌘ / win Ctrl）；ctrl / alt / shift 为各平台对应修饰键；其余为实键（K、Enter、Esc、↑…） */
export type KeyToken = string;

export interface ShortcutChord {
  keys: readonly KeyToken[];
  /** Windows 键位与 mac 不同时覆盖（如专注 / 打字机） */
  win?: readonly KeyToken[];
}

export interface ShortcutRow {
  id: string;
  label: string;
  desc?: string;
  /** 等价按键组：组间「或」分隔；组内键帽依次并排（如 ⌘ + K，或 ↑ ↓ 候选） */
  chords: readonly ShortcutChord[];
  /** 额外搜索词（英文功能别称） */
  keywords: readonly string[];
  /** 对应 domain/docs/keys.ts 的文档意图（目录完整性测试用） */
  docsIntent?: DocsKeyIntent;
  /** 桌面端可改键的「唤起快捷记录」行：键位来自当前偏好 */
  accelerator?: boolean;
}

export interface ShortcutGroup {
  id: ShortcutGroupId;
  scene: ShortcutSceneId;
  label: string;
  hint?: string;
  rows: readonly ShortcutRow[];
}

export interface ShortcutScene {
  id: ShortcutSceneId;
  label: string;
}

function k(...keys: KeyToken[]): ShortcutChord {
  return { keys };
}

const focusChord: ShortcutChord = { keys: ['mod', '.'], win: ['ctrl', 'shift', 'Enter'] };
const typewriterChord: ShortcutChord = { keys: ['ctrl', 'mod', 'T'], win: ['alt', 'shift', 'T'] };

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    id: 'global',
    scene: 'global',
    label: COPY.scGroupGlobal,
    rows: [
      { id: 'global-search', label: COPY.scSearch, chords: [k('mod', 'K')], keywords: ['search', 'find'] },
      { id: 'global-new', label: COPY.scNew, chords: [k('mod', 'N'), k('mod', '/')], keywords: ['new', 'note', 'compose'] },
      { id: 'global-settings', label: COPY.scSettings, chords: [k('mod', ',')], keywords: ['settings', 'preferences'] },
    ],
  },
  {
    id: 'composer',
    scene: 'composer',
    label: COPY.scGroupComposer,
    hint: COPY.scGroupComposerHint,
    rows: [
      { id: 'composer-submit', label: COPY.scSubmit, chords: [k('mod', 'Enter')], keywords: ['send', 'save', 'submit'] },
      { id: 'composer-cancel', label: COPY.scCancel, chords: [k('Esc')], keywords: ['close', 'cancel', 'esc'] },
      {
        id: 'composer-complete',
        label: COPY.scTagComplete,
        desc: COPY.scTagCompleteDesc,
        chords: [k('↑', '↓'), k('Enter', 'Tab'), k('Esc')],
        keywords: ['tag', 'mention', 'complete', 'autocomplete'],
      },
      { id: 'card-bold', label: COPY.scBold, chords: [k('mod', 'B')], keywords: ['bold'] },
      { id: 'card-underline', label: COPY.scUnderline, chords: [k('mod', 'U')], keywords: ['underline'] },
      { id: 'card-strike', label: COPY.scStrike, chords: [k('mod', 'shift', 'X')], keywords: ['strike', 'strikethrough'] },
    ],
  },
  {
    id: 'search',
    scene: 'search',
    label: COPY.scGroupSearch,
    hint: COPY.scGroupSearchHint,
    rows: [
      { id: 'search-select', label: COPY.scSearchSelect, chords: [k('↑'), k('↓')], keywords: ['select', 'up', 'down'] },
      { id: 'search-open', label: COPY.scSearchOpen, chords: [k('Enter'), k('Tab')], keywords: ['open', 'enter', 'tab'] },
      { id: 'search-close', label: COPY.scSearchClose, chords: [k('Esc')], keywords: ['close', 'esc'] },
    ],
  },
  {
    id: 'review',
    scene: 'review',
    label: COPY.scGroupReview,
    hint: COPY.scGroupReviewHint,
    rows: [
      { id: 'review-prev', label: COPY.reviewPrev, chords: [k('←')], keywords: ['prev', 'previous', 'left'] },
      { id: 'review-next', label: COPY.reviewNext, chords: [k('→')], keywords: ['next', 'right'] },
      { id: 'review-reply', label: COPY.scReviewReply, chords: [k('Enter')], keywords: ['reply', 'submit'] },
    ],
  },
  {
    id: 'docs-tree',
    scene: 'docs',
    label: COPY.scGroupDocsTree,
    hint: COPY.scGroupDocsTreeHint,
    rows: [
      { id: 'docs-kb-search', label: COPY.scDocsKbSearch, chords: [k('mod', 'J')], keywords: ['search', 'kb'], docsIntent: 'kb-search' },
      { id: 'docs-tree-move', label: COPY.scDocsTreeMove, chords: [k('↑'), k('↓')], keywords: ['tree', 'up', 'down'] },
      { id: 'docs-tree-fold', label: COPY.scDocsTreeFold, chords: [k('←'), k('→')], keywords: ['expand', 'collapse', 'fold'] },
      { id: 'docs-tree-open', label: COPY.scDocsTreeOpen, chords: [k('Enter')], keywords: ['open'] },
      { id: 'docs-tree-rename', label: COPY.scDocsTreeRename, chords: [k('F2')], keywords: ['rename'] },
      { id: 'docs-tree-delete', label: COPY.scDocsTreeDelete, chords: [k('Delete')], keywords: ['delete', 'backspace', 'trash', 'remove'] },
    ],
  },
  {
    id: 'docs-read',
    scene: 'docs',
    label: COPY.scGroupDocsRead,
    hint: COPY.scGroupDocsReadHint,
    rows: [
      { id: 'docs-read-edit', label: COPY.scDocsEdit, chords: [k('E')], keywords: ['edit'], docsIntent: 'edit' },
      { id: 'docs-focus', label: COPY.scDocsFocus, chords: [focusChord], keywords: ['focus', 'zen'], docsIntent: 'focus-mode' },
      { id: 'docs-read-exit', label: COPY.scDocsExitRead, chords: [k('Esc')], keywords: ['exit', 'close', 'esc'], docsIntent: 'escape' },
    ],
  },
  {
    id: 'docs-edit',
    scene: 'docs',
    label: COPY.scGroupDocsEdit,
    hint: COPY.scGroupDocsEditHint,
    rows: [
      { id: 'docs-finish', label: COPY.scDocsFinish, chords: [k('mod', 'Enter')], keywords: ['finish', 'done', 'save'], docsIntent: 'finish-edit' },
      { id: 'docs-bold', label: COPY.scBold, chords: [k('mod', 'B')], keywords: ['bold'], docsIntent: 'bold' },
      { id: 'docs-italic', label: COPY.scDocsItalic, chords: [k('mod', 'I')], keywords: ['italic'], docsIntent: 'italic' },
      { id: 'docs-code', label: COPY.scDocsCode, chords: [k('mod', 'E')], keywords: ['code', 'inline'], docsIntent: 'inline-code' },
      { id: 'docs-link', label: COPY.scDocsLink, chords: [k('mod', 'K')], keywords: ['link'], docsIntent: 'link' },
      { id: 'docs-align-left', label: COPY.scDocsAlignLeft, chords: [k('mod', 'shift', 'L')], keywords: ['align', 'left'], docsIntent: 'align-left' },
      { id: 'docs-align-center', label: COPY.scDocsAlignCenter, chords: [k('mod', 'shift', 'E')], keywords: ['align', 'center'], docsIntent: 'align-center' },
      { id: 'docs-align-right', label: COPY.scDocsAlignRight, chords: [k('mod', 'shift', 'R')], keywords: ['align', 'right'], docsIntent: 'align-right' },
      { id: 'docs-align-justify', label: COPY.scDocsAlignJustify, chords: [k('mod', 'shift', 'J')], keywords: ['align', 'justify'], docsIntent: 'align-justify' },
      { id: 'docs-find', label: COPY.scDocsFind, chords: [k('mod', 'F')], keywords: ['find', 'search'], docsIntent: 'find' },
      { id: 'docs-replace', label: COPY.scDocsReplace, chords: [k('mod', 'alt', 'F')], keywords: ['replace'], docsIntent: 'replace' },
      { id: 'docs-paragraph', label: COPY.scDocsParagraph, chords: [k('mod', 'shift', 'F')], keywords: ['paragraph', 'focus'], docsIntent: 'paragraph-focus' },
      { id: 'docs-typewriter', label: COPY.scDocsTypewriter, chords: [typewriterChord], keywords: ['typewriter'], docsIntent: 'typewriter' },
      { id: 'docs-edit-exit', label: COPY.scDocsExitEdit, chords: [k('Esc')], keywords: ['exit', 'close', 'esc'], docsIntent: 'escape' },
    ],
  },
  {
    id: 'desktop',
    scene: 'desktop',
    label: COPY.scGroupDesktop,
    hint: COPY.scGroupDesktopHint,
    rows: [
      {
        id: 'desktop-capture',
        label: COPY.scCapture,
        desc: COPY.scCaptureDesc,
        chords: [],
        keywords: ['capture', 'quick', 'global'],
        accelerator: true,
      },
    ],
  },
];

export const SHORTCUT_SCENES: readonly ShortcutScene[] = [
  { id: 'all', label: COPY.scSceneAll },
  { id: 'global', label: COPY.scSceneGlobal },
  { id: 'composer', label: COPY.scSceneComposer },
  { id: 'search', label: COPY.scSceneSearch },
  { id: 'review', label: COPY.scSceneReview },
  { id: 'docs', label: COPY.scSceneDocs },
  { id: 'desktop', label: COPY.scSceneDesktop },
];

/** 当前设备平台：macOS / iOS 系用 ⌘ 系键帽，其余按 Ctrl / Alt / Shift 展示 */
export function platformFromNavigator(platform: string): ShortcutPlatform {
  return /Mac|iPhone|iPad|iPod/i.test(platform) ? 'mac' : 'win';
}

export function shortcutGroupsFor(desktop: boolean): readonly ShortcutGroup[] {
  return desktop ? SHORTCUT_GROUPS : SHORTCUT_GROUPS.filter((g) => g.id !== 'desktop');
}

export function shortcutScenes(desktop: boolean): readonly ShortcutScene[] {
  return desktop ? SHORTCUT_SCENES : SHORTCUT_SCENES.filter((s) => s.id !== 'desktop');
}

export function findShortcutRow(id: string): ShortcutRow | null {
  for (const group of SHORTCUT_GROUPS) {
    const hit = group.rows.find((row) => row.id === id);
    if (hit) return hit;
  }
  return null;
}
