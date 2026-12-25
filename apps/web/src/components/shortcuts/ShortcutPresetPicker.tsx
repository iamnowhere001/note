/** 桌面端「唤起快捷记录」预设键帽单选（M85-01）：四个预设四选一，原生 radio 键盘可达；冲突失败由外层保留原值并提示。 */
import { COPY } from '../../design/copy.ts';
import { CAPTURE_SHORTCUT_PRESETS, DEFAULT_CAPTURE_SHORTCUT } from '../../domain/prefs/shortcutPrefs.ts';
import { acceleratorChord, acceleratorSpoken, type ShortcutPlatform } from '../../domain/shortcuts/catalog.ts';
import { ShortcutKeycaps } from './ShortcutKeycaps.tsx';

interface Props {
  accelerator: string;
  platform: ShortcutPlatform;
  busy: boolean;
  onChange: (next: string) => void;
}

export function ShortcutPresetPicker({ accelerator, platform, busy, onChange }: Props) {
  return (
    <div className="sc-presets" role="radiogroup" aria-label={COPY.scCapture}>
      {CAPTURE_SHORTCUT_PRESETS.map((preset) => {
        const chord = acceleratorChord(preset.accelerator, platform);
        const active = preset.accelerator === accelerator;
        return (
          <label key={preset.accelerator} className={`sc-preset${active ? ' is-active' : ''}`}>
            <input
              type="radio"
              name="capture-shortcut"
              className="sc-preset-input"
              checked={active}
              disabled={busy}
              onChange={() => onChange(preset.accelerator)}
            />
            <ShortcutKeycaps chords={[chord]} spoken={acceleratorSpoken(preset.accelerator, platform)} decorative />
            <span className="sr-only">{acceleratorSpoken(preset.accelerator, platform)}</span>
            {preset.accelerator === DEFAULT_CAPTURE_SHORTCUT ? (
              <span className="sc-preset-default" aria-hidden="true">
                {COPY.scCaptureDefault}
              </span>
            ) : null}
          </label>
        );
      })}
    </div>
  );
}