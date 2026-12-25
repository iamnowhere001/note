/** 快捷键速查目录 · 键帽与读屏格式（M85-01）：键位令牌 → 当前平台键帽 / 读屏全名 / 紧凑文本。 */
import { COPY } from '../../design/copy.ts';
import { acceleratorTokens } from '../prefs/shortcutPrefs.ts';
import type { ShortcutChord, ShortcutPlatform, ShortcutRow } from './catalogData.ts';

const GLYPHS: Record<ShortcutPlatform, Record<'mod' | 'ctrl' | 'alt' | 'shift', string>> = {
  mac: { mod: '⌘', ctrl: '⌃', alt: '⌥', shift: '⇧' },
  win: { mod: 'Ctrl', ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift' },
};

const SPOKEN: Record<ShortcutPlatform, Record<'mod' | 'ctrl' | 'alt' | 'shift', string>> = {
  mac: { mod: 'Command', ctrl: 'Control', alt: 'Option', shift: 'Shift' },
  win: { mod: 'Ctrl', ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift' },
};

type ModifierName = 'mod' | 'ctrl' | 'alt' | 'shift';

function isModifier(token: string): token is ModifierName {
  return token === 'mod' || token === 'ctrl' || token === 'alt' || token === 'shift';
}

/** 把一条键位规格渲染为当前平台的键帽序列（如 ['⌘', 'F'] / ['Ctrl', 'Shift', 'Enter']） */
export function renderChord(chord: ShortcutChord, platform: ShortcutPlatform): string[] {
  const tokens = platform === 'win' && chord.win ? chord.win : chord.keys;
  return tokens.map((token) => (isModifier(token) ? GLYPHS[platform][token] : token));
}

/** 读屏用键位名称（如 'Command + K'） */
export function chordSpoken(chord: ShortcutChord, platform: ShortcutPlatform): string {
  const tokens = platform === 'win' && chord.win ? chord.win : chord.keys;
  return tokens.map((token) => (isModifier(token) ? SPOKEN[platform][token] : token)).join(' + ');
}

/** 键帽序列的紧凑文本：mac 连写（⌘F / ⌃⌘T），Windows 用 + 连接（Ctrl+F / Alt+Shift+T） */
export function chordLabel(keys: readonly string[], platform: ShortcutPlatform): string {
  return platform === 'win' ? keys.join('+') : keys.join('');
}

/** 加速键字符串（CommandOrControl+Shift+Space…）→ 当前平台键帽序列 */
export function acceleratorChord(accelerator: string, platform: ShortcutPlatform): string[] {
  return acceleratorTokens(accelerator).map((token) => {
    if (token === 'CommandOrControl') return GLYPHS[platform].mod;
    if (token === 'Control') return GLYPHS[platform].ctrl;
    if (token === 'Alt') return GLYPHS[platform].alt;
    if (token === 'Shift') return GLYPHS[platform].shift;
    return token === 'Space' ? 'Space' : token;
  });
}

/** 加速键字符串的读屏名称（如 'Command + Shift + Space' / 'Ctrl + Shift + Space'） */
export function acceleratorSpoken(accelerator: string, platform: ShortcutPlatform): string {
  return acceleratorTokens(accelerator)
    .map((token) => {
      if (token === 'CommandOrControl') return SPOKEN[platform].mod;
      if (token === 'Control') return SPOKEN[platform].ctrl;
      if (token === 'Alt') return SPOKEN[platform].alt;
      if (token === 'Shift') return SPOKEN[platform].shift;
      return token === 'Space' ? 'Space' : token;
    })
    .join(' + ');
}

/** 一行在当前平台的等价键帽组（accelerator 行取当前偏好组合；空数组表示不展示键帽） */
export function shortcutRowKeys(row: ShortcutRow, platform: ShortcutPlatform, accelerator?: string): string[][] {
  if (row.accelerator) return accelerator ? [acceleratorChord(accelerator, platform)] : [];
  return row.chords.map((chord) => renderChord(chord, platform));
}

/** 一行在当前平台的等价键位文本（文档「更多」菜单键帽提示用） */
export function shortcutRowText(row: ShortcutRow, platform: ShortcutPlatform, accelerator?: string): string {
  return shortcutRowKeys(row, platform, accelerator)
    .map((keys) => chordLabel(keys, platform))
    .join(` ${COPY.scKeysOr} `);
}
