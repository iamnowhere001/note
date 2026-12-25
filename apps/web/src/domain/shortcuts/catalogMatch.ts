/** 快捷键速查目录 · 筛选与按键匹配（M85-01）：关键词 / 场景过滤，按键事件与加速键归一为同一签名。 */
import { acceleratorTokens } from '../prefs/shortcutPrefs.ts';
import { shortcutGroupsFor, type ShortcutChord, type ShortcutGroup, type ShortcutPlatform, type ShortcutRow, type ShortcutSceneId } from './catalogData.ts';
import { shortcutRowKeys } from './catalogFormat.ts';

function normalizeBase(key: string): string {
  if (key === 'Escape' || key === 'Esc') return 'esc';
  if (key === 'ArrowUp') return '↑';
  if (key === 'ArrowDown') return '↓';
  if (key === 'ArrowLeft') return '←';
  if (key === 'ArrowRight') return '→';
  if (key === ' ' || key === 'Space' || key === 'Spacebar') return 'space';
  return key.toLowerCase();
}

function modsSignature(mods: readonly string[]): string {
  return [...new Set(mods)].sort().join('+');
}

function chordSignature(chord: ShortcutChord, platform: ShortcutPlatform): string {
  const tokens = platform === 'win' && chord.win ? chord.win : chord.keys;
  const mods: string[] = [];
  let base = '';
  for (const token of tokens) {
    if (token === 'mod') mods.push(platform === 'mac' ? 'meta' : 'ctrl');
    else if (token === 'ctrl') mods.push('ctrl');
    else if (token === 'alt') mods.push('alt');
    else if (token === 'shift') mods.push('shift');
    else base = normalizeBase(token);
  }
  return `${modsSignature(mods)}|${base}`;
}

/** 加速键字符串 → 与按键事件对齐的签名（如 'meta+shift|space'） */
export function acceleratorSignature(accelerator: string, platform: ShortcutPlatform): string {
  const mods: string[] = [];
  let base = '';
  for (const token of acceleratorTokens(accelerator)) {
    if (token === 'CommandOrControl') mods.push(platform === 'mac' ? 'meta' : 'ctrl');
    else if (token === 'Control') mods.push('ctrl');
    else if (token === 'Alt') mods.push('alt');
    else if (token === 'Shift') mods.push('shift');
    else base = normalizeBase(token);
  }
  return `${modsSignature(mods)}|${base}`;
}

export interface ShortcutEventLike {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
}

const BARE_MODIFIERS = new Set(['Meta', 'Control', 'Alt', 'Shift', 'CapsLock', 'AltGraph', 'OS']);

export function isBareModifierKey(key: string): boolean {
  return BARE_MODIFIERS.has(key);
}

/** 按键事件 → 签名；纯修饰键、IME 组合输入中返回 null */
export function eventSignature(e: ShortcutEventLike, platform: ShortcutPlatform): string | null {
  if (e.isComposing || isBareModifierKey(e.key)) return null;
  const mods: string[] = [];
  if (e.metaKey) mods.push('meta');
  if (e.ctrlKey) mods.push('ctrl');
  if (e.altKey) mods.push('alt');
  if (e.shiftKey) mods.push('shift');
  let base: string;
  if (e.key === 'Backspace') base = platform === 'mac' ? 'delete' : 'backspace';
  else base = normalizeBase(e.key);
  return `${modsSignature(mods)}|${base}`;
}

function displayBaseKey(key: string, platform: ShortcutPlatform): string {
  if (key === 'Escape') return 'Esc';
  if (key === ' ') return 'Space';
  if (key === 'ArrowUp') return '↑';
  if (key === 'ArrowDown') return '↓';
  if (key === 'ArrowLeft') return '←';
  if (key === 'ArrowRight') return '→';
  if (key === 'Backspace') return platform === 'mac' ? 'Delete' : 'Backspace';
  return key.length === 1 ? key.toUpperCase() : key;
}

/** 按键事件 → 当前平台的键帽序列（「按一下试试」状态条用，如 ['⌘', 'F'] / ['Ctrl', 'F']） */
export function eventKeys(e: ShortcutEventLike, platform: ShortcutPlatform): string[] {
  const keys: string[] = [];
  if (platform === 'mac') {
    if (e.metaKey) keys.push('⌘');
    if (e.ctrlKey) keys.push('⌃');
    if (e.altKey) keys.push('⌥');
    if (e.shiftKey) keys.push('⇧');
  } else {
    if (e.ctrlKey) keys.push('Ctrl');
    if (e.altKey) keys.push('Alt');
    if (e.shiftKey) keys.push('Shift');
  }
  keys.push(displayBaseKey(e.key, platform));
  return keys;
}

export interface ShortcutMatchOptions {
  platform: ShortcutPlatform;
  desktop: boolean;
  /** 当前保存的快捷记录加速键（桌面端据此匹配快捷键） */
  accelerator?: string;
}

function rowSignatures(row: ShortcutRow, opts: ShortcutMatchOptions): string[] {
  if (row.accelerator) return opts.accelerator ? [acceleratorSignature(opts.accelerator, opts.platform)] : [];
  return row.chords.map((chord) => chordSignature(chord, opts.platform));
}

/** 按键签名 → 命中行（可多行共享同一组合，如 ⌘B 同时是卡片与文档的加粗） */
export function matchShortcutRows(signature: string, opts: ShortcutMatchOptions): ShortcutRow[] {
  const rows: ShortcutRow[] = [];
  for (const group of shortcutGroupsFor(opts.desktop)) {
    for (const row of group.rows) {
      if (rowSignatures(row, opts).includes(signature)) rows.push(row);
    }
  }
  return rows;
}

const MOD_ALIASES: Record<ShortcutPlatform, Record<string, string>> = {
  mac: { command: '⌘', cmd: '⌘', meta: '⌘', control: '⌃', ctrl: '⌃', option: '⌥', opt: '⌥', alt: '⌥', shift: '⇧' },
  win: { command: 'ctrl', cmd: 'ctrl', meta: 'ctrl', control: 'ctrl', ctrl: 'ctrl', option: 'alt', opt: 'alt', alt: 'alt', shift: 'shift' },
};

/** 查询词归一化：去掉 + 与空格，把 command / cmd / ctrl / alt / option / shift 换成当前平台的键帽写法 */
export function normalizeShortcutQuery(term: string, platform: ShortcutPlatform): string {
  let out = term.trim().toLowerCase().replace(/[+\s]/g, '');
  for (const [alias, glyph] of Object.entries(MOD_ALIASES[platform])) {
    out = out.split(alias).join(glyph);
  }
  return out;
}

export interface ShortcutGroupResult {
  group: ShortcutGroup;
  rows: readonly ShortcutRow[];
}

export interface ShortcutFilterOptions extends ShortcutMatchOptions {
  query: string;
  scene: ShortcutSceneId;
}

function termsOf(query: string, platform: ShortcutPlatform): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((term) => normalizeShortcutQuery(term, platform))
    .filter(Boolean);
}

function matchesRow(row: ShortcutRow, terms: readonly string[], opts: ShortcutFilterOptions): boolean {
  if (terms.length === 0) return true;
  const chords = shortcutRowKeys(row, opts.platform, opts.accelerator);
  const keyWords = new Set<string>();
  const compact: string[] = [];
  for (const chord of chords) {
    for (const key of chord) keyWords.add(key.toLowerCase());
    compact.push(chord.join('').toLowerCase());
  }
  const text = [row.label, row.desc ?? '', ...row.keywords].join(' ').toLowerCase();
  return terms.every((term) => {
    // 单个字母只按实键匹配（输入 e 只找用到 E 键的行，不命中含 Enter / search 的文本）
    if (/^[a-z]$/.test(term)) return keyWords.has(term);
    if (compact.some((c) => c.includes(term))) return true;
    return text.includes(term);
  });
}

/** 关键词 + 场景过滤：保留有命中的分组，空查询返回当前场景的全部行 */
export function filterShortcutGroups(opts: ShortcutFilterOptions): ShortcutGroupResult[] {
  const terms = termsOf(opts.query, opts.platform);
  const out: ShortcutGroupResult[] = [];
  for (const group of shortcutGroupsFor(opts.desktop)) {
    if (opts.scene !== 'all' && group.scene !== opts.scene) continue;
    const rows = group.rows.filter((row) => matchesRow(row, terms, opts));
    if (rows.length > 0) out.push({ group, rows });
  }
  return out;
}

export function countShortcutRows(results: readonly ShortcutGroupResult[]): number {
  return results.reduce((sum, r) => sum + r.rows.length, 0);
}
