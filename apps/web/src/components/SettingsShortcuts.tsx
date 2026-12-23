/** 设置 · 快捷键：速查表（键帽与全局快捷键保持一致）+ 桌面端全局快捷键自定义 */
import { useState } from 'react';
import { COPY } from '../design/copy.ts';
import { PLATFORM_COPY } from '../design/platformCopy.ts';
import {
  CAPTURE_SHORTCUT_PRESETS,
  captureShortcutLabel,
  modifierKeyLabel,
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

function currentModifier(): string {
  const platform = typeof navigator === 'undefined' ? '' : navigator.platform || navigator.userAgent || '';
  return modifierKeyLabel(platform);
}

function shortcutRows(mod: string): { global: ShortcutRow[]; edit: ShortcutRow[] } {
  return {
    global: [
      { label: COPY.scSearch, chords: [[mod, 'K']] },
      { label: COPY.scNew, chords: [[mod, 'N'], [mod, '/']] },
      { label: COPY.scSettings, chords: [[mod, ',']] },
    ],
    edit: [
      { label: COPY.scSubmit, chords: [[mod, 'Enter']] },
      { label: COPY.scCancel, chords: [['Esc']] },
      { label: COPY.scTagComplete, chords: [['↑', '↓'], ['Enter', 'Tab'], ['Esc']] },
    ],
  };
}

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
  const rows = shortcutRows(currentModifier());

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
      <SettingsGroup
        label={COPY.scGroupGlobal}
        footnote={desktop ? COPY.scHint : `${COPY.scHint}\n${PLATFORM_COPY.scWebGlobalHint}`}
      >
        {rows.global.map((row) => (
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
        {rows.edit.map((row) => (
          <SettingsRow key={row.label} title={row.label}>
            <Keys chords={row.chords} />
          </SettingsRow>
        ))}
      </SettingsGroup>
    </>
  );
}
