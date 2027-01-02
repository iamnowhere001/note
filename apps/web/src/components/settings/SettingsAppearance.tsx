/** 设置 · 通用：外观与阅读字体（行式下拉；字体偏好只影响笔记正文） */
import { useEffect, useState } from 'react';
import { COPY, fontSizeOption } from '../../design/copy.ts';
import { PWA_INSTALL_GUIDE } from '../../design/pwaCopy.ts';
import { isWebPlatform, type SettingsPlatform } from '../../design/platformCopy.ts';
import { pwaInstallState, promptPwaInstall, subscribePwaInstall, type PwaInstallState } from '../../app/pwa.ts';
import {
  FONT_FAMILIES,
  FONT_LEADINGS,
  FONT_SIZES,
  type FontFamily,
  type FontLeading,
  type FontPrefs,
  type FontSize,
} from '../../domain/prefs/fontPrefs.ts';
import type { ThemeMode } from '../../types.ts';
import { SelectField, SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

const THEMES: Array<{ mode: ThemeMode; label: string }> = [
  { mode: 'system', label: COPY.themeSystem },
  { mode: 'light', label: COPY.themeLight },
  { mode: 'dark', label: COPY.themeDark },
];

const FAMILY_LABELS: Record<FontFamily, string> = {
  sans: COPY.fontFamilySans,
  serif: COPY.fontFamilySerif,
  kai: COPY.fontFamilyKai,
  fangsong: COPY.fontFamilyFangsong,
  round: COPY.fontFamilyRound,
  hei: COPY.fontFamilyHei,
  wenkai: COPY.fontFamilyWenkai,
};

const FAMILIES: Array<{ family: FontFamily; label: string }> = FONT_FAMILIES.map((family) => ({
  family,
  label: FAMILY_LABELS[family],
}));

const LEADING_LABELS: Record<FontLeading, string> = {
  snug: COPY.fontLeadingSnug,
  default: COPY.fontLeadingDefault,
  loose: COPY.fontLeadingLoose,
};

interface Props {
  theme: ThemeMode;
  onTheme: (mode: ThemeMode) => void;
  font: FontPrefs;
  onFont: (next: FontPrefs) => void;
  /** 网页版才展示安装到主屏引导（桌面客户端下载入口只在「关于」页保留） */
  platform: SettingsPlatform;
}

export function SettingsAppearance({ theme, onTheme, font, onFont, platform }: Props) {
  const [installState, setInstallState] = useState<PwaInstallState>(pwaInstallState);
  useEffect(() => subscribePwaInstall(() => setInstallState(pwaInstallState())), []);
  const web = isWebPlatform(platform);
  // 没有安装事件的浏览器（iOS / macOS Safari）给手动步骤；App 内置浏览器先引导换系统浏览器
  const steps =
    installState === 'ios-guide'
      ? PWA_INSTALL_GUIDE.ios
      : installState === 'safari-guide'
        ? PWA_INSTALL_GUIDE.safari
        : null;

  return (
    <>
      <SettingsGroup label={COPY.prefsDisplayGroup} footnote={`${COPY.themeHint}\n${COPY.fontHint}`}>
        <SettingsRow title={COPY.themeLabel} desc={COPY.themeDesc}>
          <SelectField ariaLabel={COPY.themeLabel} value={theme} onChange={(value) => onTheme(value as ThemeMode)}>
            {THEMES.map((t) => (
              <option key={t.mode} value={t.mode}>
                {t.label}
              </option>
            ))}
          </SelectField>
        </SettingsRow>

        <SettingsRow title={COPY.fontFamilyLabel} desc={COPY.fontFamilyDesc}>
          <SelectField
            ariaLabel={COPY.fontFamilyLabel}
            value={font.family}
            onChange={(value) => onFont({ ...font, family: value as FontFamily })}
          >
            {FAMILIES.map((f) => (
              <option key={f.family} value={f.family}>
                {f.label}
              </option>
            ))}
          </SelectField>
        </SettingsRow>

        <SettingsRow title={COPY.fontSizeLabel}>
          <SelectField
            ariaLabel={COPY.fontSizeLabel}
            value={String(font.size)}
            onChange={(value) => onFont({ ...font, size: Number(value) as FontSize })}
          >
            {FONT_SIZES.map((size) => (
              <option key={size} value={String(size)}>
                {fontSizeOption(size)}
              </option>
            ))}
          </SelectField>
        </SettingsRow>

        <SettingsRow title={COPY.fontLeadingLabel}>
          <SelectField
            ariaLabel={COPY.fontLeadingLabel}
            value={font.leading}
            onChange={(value) => onFont({ ...font, leading: value as FontLeading })}
          >
            {FONT_LEADINGS.map((leading) => (
              <option key={leading} value={leading}>
                {LEADING_LABELS[leading]}
              </option>
            ))}
          </SelectField>
        </SettingsRow>
      </SettingsGroup>
      {web && installState === 'prompt' && (
        <SettingsGroup label={COPY.pwaInstallGroup} footnote={COPY.pwaInstallHint}>
          <SettingsRow title={COPY.pwaInstallTitle} desc={COPY.pwaInstallDesc}>
            <button type="button" className="btn btn-line btn-sm" onClick={() => void promptPwaInstall()}>
              {COPY.pwaInstallButton}
            </button>
          </SettingsRow>
        </SettingsGroup>
      )}
      {web && installState === 'in-app' && (
        <SettingsGroup label={COPY.pwaInstallGroup}>
          <SettingsRow title={COPY.pwaInstallTitle} desc={COPY.pwaInstallInAppDesc} />
        </SettingsGroup>
      )}
      {web && steps && (
        <SettingsGroup label={COPY.pwaInstallGroup} footnote={COPY.pwaInstallHint}>
          <SettingsRow
            title={COPY.pwaInstallTitle}
            desc={
              <>
                <p>{COPY.pwaInstallDesc}</p>
                <ol
                  aria-label={PWA_INSTALL_GUIDE.stepsLabel}
                  className="mt-1.5 flex list-decimal flex-col gap-1 pl-4 text-[var(--ink)]"
                >
                  {steps.map((step) => (
                    <li key={step} className="pl-0.5">
                      {step}
                    </li>
                  ))}
                </ol>
              </>
            }
          />
        </SettingsGroup>
      )}
    </>
  );
}
