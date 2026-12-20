/** 设置 · 快捷键：速查表（键帽与全局快捷键保持一致）+ 桌面端全局快捷键自定义 */
import { useState } from 'react';
import { COPY } from '../design/copy.ts';
import {
  CAPTURE_SHORTCUT_PRESETS,
  captureShortcutLabel,
  readCaptureShortcut,
  writeCaptureShortcut,
} from '../domain/prefs/shortcutPrefs.ts';
import { tauriInvoke } from '../app/tauri.ts';
import { dictationAvailable, readVoiceEnabled, writeVoiceEnabled } from '../capture/dictation.ts';
import { SelectField, SettingsGroup, SettingsRow, Switch } from './SettingsPrimitives.tsx';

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
  const [accelerator, setAccelerator] = useState(readCaptureShortcut);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(() => readVoiceEnabled());

  const changeShortcut = (next: string) => {
    if (busy || next === accelerator) return;
    setBusy(true);
    setError(null);
    void tauriInvoke('set_capture_shortcut', { accelerator: next })
      .then(() => {
        writeCaptureShortcut(next);
        setAccelerator(next);
      })
      .catch(() => setError(COPY.scCaptureConflict))
      .finally(() => setBusy(false));
  };

  return (
    <>
      <SettingsGroup label={COPY.scGroupGlobal} footnote={COPY.scHint}>
        {GLOBAL_ROWS.map((row) => (
          <SettingsRow key={row.label} title={row.label}>
            <Keys chords={row.chords} />
          </SettingsRow>
        ))}
        {desktop && (
          <SettingsRow title={COPY.scCapture} desc={COPY.scCaptureDesc} stack>
            <div className="flex flex-col items-end gap-1">
              <SelectField ariaLabel={COPY.scCapture} value={accelerator} onChange={changeShortcut}>
                {CAPTURE_SHORTCUT_PRESETS.map((preset) => (
                  <option key={preset.accelerator} value={preset.accelerator}>
                    {captureShortcutLabel(preset.accelerator)}
                  </option>
                ))}
              </SelectField>
              {error && (
                <p role="alert" className="text-[11.5px] text-[var(--danger)]">
                  {error}
                </p>
              )}
            </div>
          </SettingsRow>
        )}
      </SettingsGroup>
      {desktop && dictationAvailable() && (
        <SettingsGroup label={COPY.voiceGroup} footnote={COPY.voiceInputHint}>
          <SettingsRow title={COPY.voiceInputLabel} desc={COPY.voiceInputDesc}>
            <Switch
              checked={voiceEnabled}
              label={COPY.voiceInputLabel}
              onChange={(next) => {
                writeVoiceEnabled(next);
                setVoiceEnabled(next);
              }}
            />
          </SettingsRow>
        </SettingsGroup>
      )}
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
