/** 设置 · 网络与隐私：联网开关（自动加载网络图片、自动检查更新）、隐私边界只读说明与网络代理说明 */
import { useEffect, useState } from 'react';
import { NETWORK_COPY } from '../../design/networkCopy.ts';
import { PLATFORM_COPY } from '../../design/platformCopy.ts';
import { isMobileClient } from '../../domain/about/update.ts';
import {
  readAutoCheckUpdates,
  readAutoLoadImages,
  subscribeNetworkPrefs,
  writeAutoCheckUpdates,
  writeAutoLoadImages,
} from '../../domain/prefs/networkPrefs.ts';
import { checkDesktopUpdate } from '../../hooks/useDesktopUpdate.ts';
import { SettingsGroup, SettingsRow, Switch } from './SettingsPrimitives.tsx';

interface Props {
  /** 桌面端（Tauri）：自动检查更新作用于启动/回前台/定时复查 */
  desktop: boolean;
}

export function SettingsNetwork({ desktop }: Props) {
  const mobile = !desktop && isMobileClient();
  const canAutoUpdate = desktop || mobile;
  const [autoImages, setAutoImages] = useState(readAutoLoadImages);
  const [autoUpdate, setAutoUpdate] = useState(readAutoCheckUpdates);

  useEffect(
    () =>
      subscribeNetworkPrefs(() => {
        setAutoImages(readAutoLoadImages());
        setAutoUpdate(readAutoCheckUpdates());
      }),
    [],
  );

  return (
    <>
      <SettingsGroup label={NETWORK_COPY.networkGroup} footnote={NETWORK_COPY.networkPrefsFootnote}>
        <SettingsRow title={NETWORK_COPY.autoImagesLabel} desc={NETWORK_COPY.autoImagesDesc}>
          <Switch
            checked={autoImages}
            label={NETWORK_COPY.autoImagesLabel}
            onChange={(next) => writeAutoLoadImages(next)}
          />
        </SettingsRow>
        {canAutoUpdate ? (
          <SettingsRow
            title={NETWORK_COPY.autoUpdateLabel}
            desc={desktop ? NETWORK_COPY.autoUpdateDescDesktop : NETWORK_COPY.autoUpdateDescMobile}
          >
            <Switch
              checked={autoUpdate}
              label={NETWORK_COPY.autoUpdateLabel}
              onChange={(next) => {
                writeAutoCheckUpdates(next);
                // 重新开启时当次就补一次检查；关闭后由更新 hook 与关于页各自跳过自动检查
                if (desktop && next) void checkDesktopUpdate(true);
              }}
            />
          </SettingsRow>
        ) : (
          <SettingsRow title={NETWORK_COPY.autoUpdateLabel} desc={NETWORK_COPY.autoUpdateDescWeb}>
            <span className="pill">{NETWORK_COPY.autoUpdateBadgeWeb}</span>
          </SettingsRow>
        )}
      </SettingsGroup>

      <SettingsGroup label={NETWORK_COPY.privacyGroup}>
        <SettingsRow title={NETWORK_COPY.privacyStatsLabel} desc={NETWORK_COPY.privacyStatsDesc}>
          <span className="pill">{NETWORK_COPY.privacyStatsBadge}</span>
        </SettingsRow>
        <SettingsRow title={NETWORK_COPY.privacyCrashLabel} desc={NETWORK_COPY.privacyCrashDesc}>
          <span className="pill">{NETWORK_COPY.privacyCrashBadge}</span>
        </SettingsRow>
        <SettingsRow title={NETWORK_COPY.privacyDataLabel} desc={NETWORK_COPY.privacyDataDesc}>
          <span className="pill">{NETWORK_COPY.privacyDataBadge}</span>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow
          title={NETWORK_COPY.proxyLabel}
          desc={desktop ? PLATFORM_COPY.proxyDescDesktop : PLATFORM_COPY.proxyDescWeb}
        >
          <span className="pill is-muted">{NETWORK_COPY.proxyBadge}</span>
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
