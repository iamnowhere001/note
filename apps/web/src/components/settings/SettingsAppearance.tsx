/** 设置 · 通用：外观与阅读字体（行式下拉 + 实时预览；字体偏好只影响笔记正文） */
import { useEffect, useState } from 'react';
import { COPY, fontSizeOption } from '../../design/copy.ts';
import { CLIENT_DOWNLOAD_URL, PLATFORM_COPY, isWebPlatform, type SettingsPlatform } from '../../design/platformCopy.ts';
import { canInstallPwa, promptPwaInstall, subscribePwaInstall } from '../../app/pwa.ts';
import { isMobileClient } from '../../domain/about/update.ts';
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
  /** 网页版才展示安装到主屏与下载桌面客户端引导 */
  platform: SettingsPlatform;
}

export function SettingsAppearance({ theme, onTheme, font, onFont, platform }: Props) {
  const [installable, setInstallable] = useState(canInstallPwa);
  useEffect(() => subscribePwaInstall(() => setInstallable(canInstallPwa())), []);
  const web = isWebPlatform(platform);
  const mobile = web && isMobileClient();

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

      <div className="font-preview" aria-live="polite">
        <span className="font-preview-label">{COPY.fontPreviewLabel}</span>
        <p className="font-preview-text">{COPY.fontPreviewText}</p>
      </div>
    </SettingsGroup>
    {installable && web && (
      <SettingsGroup label={COPY.pwaInstallGroup} footnote={COPY.pwaInstallHint}>
        <SettingsRow title={COPY.pwaInstallTitle} desc={COPY.pwaInstallDesc}>
          <button type="button" className="btn btn-line btn-sm" onClick={() => void promptPwaInstall()}>
            {COPY.pwaInstallButton}
          </button>
        </SettingsRow>
      </SettingsGroup>
    )}
    {web && (
      <SettingsGroup label={PLATFORM_COPY.clientGroup} footnote={mobile ? undefined : PLATFORM_COPY.clientHintWeb}>
        {mobile ? (
          <SettingsRow title={PLATFORM_COPY.clientTitleMobile} desc={PLATFORM_COPY.clientDescMobile}>
            <span className="pill is-muted">{PLATFORM_COPY.clientBadgeMobile}</span>
          </SettingsRow>
        ) : (
          <SettingsRow title={PLATFORM_COPY.clientTitleWeb} desc={PLATFORM_COPY.clientDescWeb}>
            <a className="btn btn-primary btn-sm" href={CLIENT_DOWNLOAD_URL} target="_blank" rel="noreferrer">
              {PLATFORM_COPY.clientDownload}
            </a>
          </SettingsRow>
        )}
      </SettingsGroup>
    )}
    </>
  );
}
