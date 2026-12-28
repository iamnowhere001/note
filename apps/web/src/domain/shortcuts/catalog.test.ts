import { describe, expect, it } from 'vitest';
import { resolveDocsKey, type DocsKeyInput, type DocsKeyIntent, type DocsKeyScope } from '../docs/keys.ts';
import { COPY } from '../../design/copy.ts';
import {
  acceleratorChord,
  acceleratorSignature,
  chordLabel,
  chordSpoken,
  countShortcutRows,
  eventKeys,
  eventSignature,
  filterShortcutGroups,
  findShortcutRow,
  matchShortcutRows,
  platformFromNavigator,
  renderChord,
  shortcutGroupsFor,
  shortcutRowText,
  shortcutScenes,
  type ShortcutChord,
  type ShortcutPlatform,
  type ShortcutRow,
} from './catalog.ts';

const REQUIRED_DOC_INTENTS: Record<Exclude<DocsKeyIntent, null>, true> = {
  edit: true,
  'finish-edit': true,
  'focus-mode': true,
  typewriter: true,
  'paragraph-focus': true,
  find: true,
  replace: true,
  link: true,
  bold: true,
  italic: true,
  'inline-code': true,
  'align-left': true,
  'align-center': true,
  'align-right': true,
  'align-justify': true,
  'kb-search': true,
  escape: true,
};

const baseFilter = { query: '', scene: 'all' as const, platform: 'mac' as const, desktop: true, accelerator: 'CommandOrControl+Shift+Space' };
const allRowIds = (results: ReturnType<typeof filterShortcutGroups>): string[] => results.flatMap((r) => r.rows.map((row) => row.id));

function rowKeySpec(row: ShortcutRow, platform: ShortcutPlatform): ShortcutChord[] {
  return row.chords.map((chord) => (platform === 'win' && chord.win ? { keys: chord.win } : chord));
}

function docInputFromChord(chord: ShortcutChord, platform: ShortcutPlatform): DocsKeyInput {
  const input: DocsKeyInput = { key: '', metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
  let base = '';
  for (const token of chord.keys) {
    if (token === 'mod') {
      if (platform === 'mac') input.metaKey = true;
      else input.ctrlKey = true;
    } else if (token === 'ctrl') input.ctrlKey = true;
    else if (token === 'alt') input.altKey = true;
    else if (token === 'shift') input.shiftKey = true;
    else base = token;
  }
  input.key = base === 'Esc' ? 'Escape' : base;
  return input;
}

function scopeFor(intent: DocsKeyIntent): DocsKeyScope {
  if (intent === 'kb-search') return { reading: false, editing: false, kbPage: true };
  if (intent === 'edit' || intent === 'focus-mode') return { reading: true, editing: false };
  return { reading: false, editing: true };
}

describe('快捷键目录：平台键帽与读法', () => {
  it('mac 用 ⌘ ⌃ ⌥ ⇧，Windows 用 Ctrl / Alt / Shift，并按平台差异覆盖专注与打字机', () => {
    const find = findShortcutRow('docs-find')!;
    expect(renderChord(find.chords[0]!, 'mac')).toEqual(['⌘', 'F']);
    expect(renderChord(find.chords[0]!, 'win')).toEqual(['Ctrl', 'F']);
    expect(shortcutRowText(find, 'mac')).toBe('⌘F');
    expect(shortcutRowText(find, 'win')).toBe('Ctrl+F');

    const focus = findShortcutRow('docs-focus')!;
    expect(shortcutRowText(focus, 'mac')).toBe('⌘.');
    expect(shortcutRowText(focus, 'win')).toBe('Ctrl+Shift+Enter');

    const typewriter = findShortcutRow('docs-typewriter')!;
    expect(shortcutRowText(typewriter, 'mac')).toBe('⌃⌘T');
    expect(shortcutRowText(typewriter, 'win')).toBe('Alt+Shift+T');

    const paragraph = findShortcutRow('docs-paragraph')!;
    expect(shortcutRowText(paragraph, 'mac')).toBe('⌘⇧F');
    expect(shortcutRowText(paragraph, 'win')).toBe('Ctrl+Shift+F');
  });

  it('多组等价键用「或」连接，读屏名称展开修饰键全名', () => {
    const fresh = findShortcutRow('global-new')!;
    expect(shortcutRowText(fresh, 'mac')).toBe(`⌘N ${COPY.scKeysOr} ⌘/`);
    expect(chordSpoken(fresh.chords[0]!, 'mac')).toBe('Command + N');
    expect(chordSpoken(fresh.chords[0]!, 'win')).toBe('Ctrl + N');
  });

  it('快捷记录加速键按平台渲染（CommandOrControl → ⌘ / Ctrl，Control → ⌃ / Ctrl）', () => {
    expect(acceleratorChord('CommandOrControl+Shift+Space', 'mac')).toEqual(['⌘', '⇧', 'Space']);
    expect(acceleratorChord('CommandOrControl+Shift+Space', 'win')).toEqual(['Ctrl', 'Shift', 'Space']);
    expect(acceleratorChord('Control+Shift+Space', 'mac')).toEqual(['⌃', '⇧', 'Space']);
    expect(acceleratorChord('Control+Shift+Space', 'win')).toEqual(['Ctrl', 'Shift', 'Space']);
    expect(acceleratorSignature('CommandOrControl+Shift+Space', 'mac')).toBe('meta+shift|space');
    expect(acceleratorSignature('CommandOrControl+Shift+Space', 'win')).toBe('ctrl+shift|space');
  });

  it('平台识别：Mac / iPad 走 mac，其余走 win', () => {
    expect(platformFromNavigator('MacIntel')).toBe('mac');
    expect(platformFromNavigator('Win32')).toBe('win');
    expect(platformFromNavigator('Linux x86_64')).toBe('win');
  });
});

describe('快捷键目录：覆盖文档全部意图且与 resolveDocsKey 一致', () => {
  it('domain/docs/keys.ts 的每个意图都出现在目录里（新增意图未补目录会类型检查失败）', () => {
    const covered = new Set(shortcutGroupsFor(true).flatMap((g) => g.rows.map((row) => row.docsIntent)).filter(Boolean));
    for (const intent of Object.keys(REQUIRED_DOC_INTENTS)) {
      expect(covered.has(intent as DocsKeyIntent), `速查目录缺少文档意图：${intent}`).toBe(true);
    }
  });

  it('目录里每条文档键位在 mac 与 Windows 上都被 resolveDocsKey 解析回同一意图', () => {
    const rows = shortcutGroupsFor(true)
      .flatMap((g) => g.rows)
      .filter((row) => row.docsIntent !== undefined);
    expect(rows.length).toBeGreaterThanOrEqual(14);
    for (const platform of ['mac', 'win'] as const) {
      for (const row of rows) {
        const intent = row.docsIntent!;
        const chords = rowKeySpec(row, platform);
        expect(chords.length, `${row.id} 缺少键位`).toBeGreaterThan(0);
        for (const chord of chords) {
          const got = resolveDocsKey(docInputFromChord(chord, platform), scopeFor(intent));
          expect(got, `${row.id} / ${platform} / ${chord.keys.join('+')} 应为 ${intent}`).toBe(intent);
        }
      }
    }
  });

  it('专注模式在编辑态同样可用，Windows 的 Ctrl+Shift+Enter 不被误判成完成编辑', () => {
    expect(resolveDocsKey({ key: '.', metaKey: true, ctrlKey: false, shiftKey: false, altKey: false }, { reading: false, editing: true })).toBe('focus-mode');
    expect(resolveDocsKey({ key: 'Enter', metaKey: false, ctrlKey: true, shiftKey: true, altKey: false }, { reading: false, editing: true })).toBe('focus-mode');
  });
});

describe('快捷键目录：关键词与场景筛选', () => {
  it('网页版不出现桌面端分组与场景，桌面端出现', () => {
    expect(shortcutGroupsFor(false).some((g) => g.id === 'desktop')).toBe(false);
    expect(shortcutGroupsFor(true).some((g) => g.id === 'desktop')).toBe(true);
    expect(shortcutScenes(false).some((s) => s.id === 'desktop')).toBe(false);
    expect(shortcutScenes(true).some((s) => s.id === 'desktop')).toBe(true);
  });

  it('空查询返回全部行；场景筛选只保留该场景分组', () => {
    const all = filterShortcutGroups(baseFilter);
    expect(countShortcutRows(all)).toBe(shortcutGroupsFor(true).reduce((n, g) => n + g.rows.length, 0));
    const docs = filterShortcutGroups({ ...baseFilter, scene: 'docs' });
    expect(docs.map((r) => r.group.id)).toEqual(['docs-tree', 'docs-read', 'docs-edit']);
    expect(filterShortcutGroups({ ...baseFilter, scene: 'desktop', desktop: false })).toEqual([]);
  });

  it('按功能名搜索：查找、替换、专注各自只命中对应行', () => {
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, query: '查找' }))).toEqual(['docs-find']);
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, query: '替换' }))).toEqual(['docs-replace']);
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, query: '专注' }))).toEqual(['docs-focus', 'docs-read-exit']);
  });

  it('按按键搜索：⌘F / cmd+f 命中查找；多个关键词按「且」组合；mac 的 ctrl+f 不冒充 ⌘F', () => {
    for (const query of ['⌘F', '⌘f', 'cmd+f']) {
      expect(allRowIds(filterShortcutGroups({ ...baseFilter, query })), query).toEqual(['docs-find']);
    }
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, query: 'command f' }))).toEqual(['docs-find', 'docs-replace', 'docs-paragraph']);
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, platform: 'win', query: 'ctrl+f' }))).toEqual(['docs-find']);
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, platform: 'win', query: 'cmd+f' }))).toEqual(['docs-find']);
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, query: 'ctrl+f' }))).not.toContain('docs-find');
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, platform: 'win', query: 'alt+shift+t' }))).toEqual(['docs-typewriter']);
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, platform: 'win', query: 'ctrl+shift+enter' }))).toEqual(['docs-focus']);
  });

  it('单个字母只按实键命中：e 命中进入编辑与行内代码，不命中只含 Enter 的记下', () => {
    const ids = allRowIds(filterShortcutGroups({ ...baseFilter, query: 'e' }));
    expect(ids).toContain('docs-read-edit');
    expect(ids).toContain('docs-code');
    expect(ids).not.toContain('composer-submit');
  });

  it('无命中返回空；桌面端快捷记录按当前加速键可搜到，网页版搜不到', () => {
    expect(filterShortcutGroups({ ...baseFilter, query: '不存在的功能' })).toEqual([]);
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, query: '⌘⇧Space' }))).toContain('desktop-capture');
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, desktop: false, query: '⌘⇧Space' }))).not.toContain('desktop-capture');
    expect(allRowIds(filterShortcutGroups({ ...baseFilter, accelerator: 'Alt+Shift+Space', query: '⌥⇧Space' }))).toContain('desktop-capture');
  });
});

describe('快捷键目录：按键事件签名与「按一下试试」匹配', () => {
  const ev = (key: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'isComposing', boolean>> = {}) => ({
    key,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    ...mods,
  });

  it('⌘F 命中查找，⌘B 同时命中卡片与文档的加粗', () => {
    const opts = { platform: 'mac' as const, desktop: false };
    expect(matchShortcutRows(eventSignature(ev('f', { metaKey: true }), 'mac')!, opts).map((r) => r.id)).toEqual(['docs-find']);
    expect(matchShortcutRows(eventSignature(ev('X', { metaKey: true, shiftKey: true }), 'mac')!, opts).map((r) => r.id)).toEqual(['card-strike']);
    expect(matchShortcutRows(eventSignature(ev('b', { metaKey: true }), 'mac')!, opts).map((r) => r.id)).toEqual(['card-bold', 'docs-bold']);
  });

  it('单键 E 命中进入编辑，单键修饰符与 IME 组合态不产生签名', () => {
    const opts = { platform: 'mac' as const, desktop: false };
    expect(matchShortcutRows(eventSignature(ev('e'), 'mac')!, opts).map((r) => r.id)).toEqual(['docs-read-edit']);
    expect(eventSignature(ev('Meta', { metaKey: true }), 'mac')).toBeNull();
    expect(eventSignature(ev('Shift', { shiftKey: true }), 'mac')).toBeNull();
    expect(eventSignature(ev('f', { metaKey: true, isComposing: true }), 'mac')).toBeNull();
  });

  it('Windows 组合：Ctrl+Shift+Enter 专注、Alt+Shift+T 打字机、Backspace 不当作删除文档', () => {
    const opts = { platform: 'win' as const, desktop: false };
    expect(matchShortcutRows(eventSignature(ev('Enter', { ctrlKey: true, shiftKey: true }), 'win')!, opts).map((r) => r.id)).toEqual(['docs-focus']);
    expect(matchShortcutRows(eventSignature(ev('T', { altKey: true, shiftKey: true }), 'win')!, opts).map((r) => r.id)).toEqual(['docs-typewriter']);
    expect(matchShortcutRows(eventSignature(ev('Backspace'), 'win')!, opts)).toEqual([]);
    expect(matchShortcutRows(eventSignature(ev('Backspace'), 'mac')!, { platform: 'mac', desktop: false }).map((r) => r.id)).toEqual(['docs-tree-delete']);
  });

  it('未收录组合返回空；桌面端快捷记录按当前加速键匹配、网页版不匹配', () => {
    expect(matchShortcutRows(eventSignature(ev('q', { metaKey: true }), 'mac')!, { platform: 'mac', desktop: false })).toEqual([]);
    const sig = eventSignature(ev(' ', { metaKey: true, shiftKey: true }), 'mac')!;
    expect(matchShortcutRows(sig, { platform: 'mac', desktop: true, accelerator: 'CommandOrControl+Shift+Space' }).map((r) => r.id)).toEqual(['desktop-capture']);
    expect(matchShortcutRows(sig, { platform: 'mac', desktop: false, accelerator: 'CommandOrControl+Shift+Space' })).toEqual([]);
  });

  it('事件键帽文本按平台渲染（⌘⇧X / Ctrl+Alt+F / Esc / ←）', () => {
    expect(eventKeys(ev('X', { metaKey: true, shiftKey: true }), 'mac')).toEqual(['⌘', '⇧', 'X']);
    expect(chordLabel(eventKeys(ev('f', { ctrlKey: true, altKey: true }), 'win'), 'win')).toBe('Ctrl+Alt+F');
    expect(chordLabel(eventKeys(ev('Escape'), 'mac'), 'mac')).toBe('Esc');
    expect(chordLabel(eventKeys(ev('ArrowLeft'), 'mac'), 'mac')).toBe('←');
  });
});