/** 设置 · 快捷键：只读速查表（键帽与全局快捷键保持一致） */
import { COPY } from '../copy.ts';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

interface ShortcutRow {
  label: string;
  /** 多组等价按键（如 ⌘N / ⌘/），组间用斜线分隔 */
  chords: string[][];
}

const GLOBAL_ROWS: ShortcutRow[] = [
  { label: COPY.scSearch, chords: [['⌘', 'K']] },
  { label: COPY.scNew, chords: [['⌘', 'N'], ['⌘', '/']] },
  { label: COPY.scSettings, chords: [['⌘', ',']] },
];

const EDIT_ROWS: ShortcutRow[] = [
  { label: COPY.scSubmit, chords: [['⌘', 'Enter']] },
  { label: COPY.scCancel, chords: [['Esc']] },
  { label: COPY.scTagComplete, chords: [['↑', '↓'], ['Enter', 'Tab'], ['Esc']] },
];

function Keys({ chords }: { chords: string[][] }) {
  return (
    <span className="settings-keys">
      {chords.map((chord, ci) => (
        <span key={ci} className="settings-chord">
          {ci > 0 && <span className="settings-chord-or">/</span>}
          {chord.map((key) => (
            <span key={key} className="kbd">
              {key}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

export function SettingsShortcuts({ desktop }: { desktop: boolean }) {
  return (
    <>
      <SettingsGroup label={COPY.scGroupGlobal} footnote={COPY.scHint}>
        {GLOBAL_ROWS.map((row) => (
          <SettingsRow key={row.label} title={row.label}>
            <Keys chords={row.chords} />
          </SettingsRow>
        ))}
        {desktop && (
          <SettingsRow title={COPY.scCapture}>
            <Keys chords={[['⌘', '⇧', 'Space']]} />
          </SettingsRow>
        )}
      </SettingsGroup>
      <SettingsGroup label={COPY.scGroupEdit}>
        {EDIT_ROWS.map((row) => (
          <SettingsRow key={row.label} title={row.label}>
            <Keys chords={row.chords} />
          </SettingsRow>
        ))}
      </SettingsGroup>
    </>
  );
}
