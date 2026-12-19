/** 设置 · 通用：主题选择（三张迷你纸页预览卡，明暗一眼可见） */
import { COPY } from '../copy.ts';
import type { ThemeMode } from '../types.ts';
import { IconCheck } from './Icon.tsx';
import { SettingsGroup } from './SettingsPrimitives.tsx';

const THEMES: Array<{ mode: ThemeMode; label: string }> = [
  { mode: 'system', label: COPY.themeSystem },
  { mode: 'light', label: COPY.themeLight },
  { mode: 'dark', label: COPY.themeDark },
];

function Mini({ tone }: { tone: 'light' | 'dark' }) {
  return (
    <span className={`theme-mini theme-mini-${tone}`}>
      <span className="theme-mini-rail">
        <i />
        <i />
        <i />
      </span>
      <span className="theme-mini-body">
        <span className="theme-mini-card">
          <i />
          <i />
        </span>
        <span className="theme-mini-card">
          <i />
          <i />
        </span>
      </span>
    </span>
  );
}

function ThemeShot({ mode }: { mode: ThemeMode }) {
  if (mode === 'system') {
    return (
      <span className="theme-shot is-system" aria-hidden="true">
        <span className="theme-half">
          <Mini tone="light" />
        </span>
        <span className="theme-half">
          <Mini tone="dark" />
        </span>
      </span>
    );
  }
  return (
    <span className="theme-shot" aria-hidden="true">
      <Mini tone={mode} />
    </span>
  );
}

interface Props {
  theme: ThemeMode;
  onTheme: (mode: ThemeMode) => void;
}

export function SettingsAppearance({ theme, onTheme }: Props) {
  return (
    <SettingsGroup label={COPY.appearance} footnote={COPY.themeHint}>
      <div className="settings-block">
        <div className="settings-block-head">
          <div className="settings-row-title">{COPY.themeLabel}</div>
          <div className="settings-row-desc">{COPY.themeDesc}</div>
        </div>
        <div className="theme-grid" role="group" aria-label={COPY.themeLabel}>
          {THEMES.map(({ mode, label }) => {
            const active = theme === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                className={`theme-card${active ? ' is-active' : ''}`}
                onClick={() => onTheme(mode)}
              >
                <ThemeShot mode={mode} />
                <span className="theme-card-foot">
                  <span className="theme-card-label">{label}</span>
                  <span className="theme-card-check" aria-hidden="true">
                    {active && <IconCheck size={12} />}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </SettingsGroup>
  );
}
